import {
  Component,
  Input,
  OnInit,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  ModalController,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonItem,
  IonButtons,
  IonButton,
  IonIcon,
  IonList,
  IonItemGroup,
  IonNote,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonFooter,
} from "@ionic/angular";
import fractionjs from "fraction.js";
import {
  decodeBasicHtmlEntities,
  getAnchorMeasurement,
  getAnchorUnitOptions,
  getTargetSystem,
  parseIngredients,
  parseYieldCount,
  stripIngredient,
  type AnchorUnitOption,
  type UnitSystem,
  ParsedIngredient,
  type DecimalNotation,
  applyDecimalNotation,
  localeToPlainNumber,
  formatQuantity,
} from "@recipesage/util/shared";
import { SHARED_UI_IMPORTS } from "../../providers/shared-ui.provider";
import { closeOutline } from "ionicons/icons";
import { addIcons } from "ionicons";

export type { UnitSystem };

const SCALE_FRACTION_TOLERANCE = 1e-5;
const MAX_SCALE_DENOMINATOR = 100;

interface AnchorOption {
  index: number;
  label: string;
  units: AnchorUnitOption[];
}

@Component({
  standalone: true,
  selector: "scale-recipe",
  templateUrl: "scale-recipe.component.html",
  styleUrls: ["scale-recipe.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonItem,
    IonButtons,
    IonButton,
    IonIcon,
    IonList,
    IonItemGroup,
    IonNote,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonFooter,
  ],
})
export class ScaleRecipeComponent implements OnInit {
  private modalCtrl = inject(ModalController);

  @Input() scale: string = "1";
  @Input() unitSystem: UnitSystem = "original";
  @Input() yieldText: string | null = null;
  @Input() ingredients: ParsedIngredient[] = [];
  @Input() decimalNotationMode: DecimalNotation = ".";

  originalServings: number | null = null;
  servingsInput: string = "";

  anchorOptions: AnchorOption[] = [];
  anchorIndex: number | null = null;
  anchorUnit: string = "";
  anchorQtyInput: string = "";

  readonly presets = ["1/2", "1", "2", "3", "4"];

  constructor() {
    addIcons({ closeOutline });
  }

  ngOnInit() {
    this.scale = applyDecimalNotation(this.scale, this.decimalNotationMode);
    this.originalServings = parseYieldCount(
      this.yieldText,
      this.decimalNotationMode,
    );
    this.refreshServingsFromScale();
    this.anchorOptions = this.buildAnchorOptions();
  }

  private buildAnchorOptions(): AnchorOption[] {
    const targetSystem = getTargetSystem(this.unitSystem);
    const decimalNotationMode = this.decimalNotationMode;
    return this.ingredients
      .map((ingredient, index) => {
        if (ingredient.isHeader) return null;
        const sourceText =
          targetSystem !== undefined
            ? (parseIngredients(ingredient.originalContent, "1", {
                targetSystem,
                decimalNotationMode,
              })[0]?.plaintextContent ?? ingredient.originalContent)
            : ingredient.originalContent;
        const units = getAnchorUnitOptions(sourceText, decimalNotationMode);
        if (units.length === 0) return null;
        const name = stripIngredient(ingredient.originalContent).trim();
        if (!name) return null;
        return {
          index,
          label: decodeBasicHtmlEntities(name),
          units,
        };
      })
      .filter((option): option is AnchorOption => option !== null);
  }

  private toNumeric(value: string | number | null | undefined): number | null {
    if (value === null || value === undefined) return null;
    const trimmed = String(value).trim();
    if (!trimmed) return null;
    try {
      const parsed = fractionjs(
        localeToPlainNumber(trimmed, this.decimalNotationMode),
      ).valueOf();
      if (!Number.isFinite(parsed) || parsed <= 0) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  private setScaleFromNumber(
    value: number,
    opts: { skipServings?: boolean; skipAnchor?: boolean } = {},
  ) {
    // Weights rarely divide evenly, and "396173/422826" is no use to a cook
    const fraction = fractionjs(value).simplify(SCALE_FRACTION_TOLERANCE);
    this.scale =
      Number(fraction.d) <= MAX_SCALE_DENOMINATOR && Number(fraction.n) > 0
        ? fraction.toFraction(true)
        : applyDecimalNotation(
            Number(value.toPrecision(5)).toString(),
            this.decimalNotationMode,
          );
    if (!opts.skipServings) this.refreshServingsFromScale();
    if (!opts.skipAnchor) this.refreshAnchorQtyFromScale();
  }

  private refreshServingsFromScale() {
    if (this.originalServings === null) return;
    const scaleValue = this.toNumeric(this.scale) ?? 1;
    const scaled = this.originalServings * scaleValue;
    this.servingsInput = this.formatCount(scaled);
  }

  private refreshAnchorQtyFromScale() {
    if (this.anchorIndex === null) return;
    const ingredient = this.ingredients[this.anchorIndex];
    if (!ingredient) return;
    const scaleStr = this.scale.trim() || "1";
    const scaleValue = this.toNumeric(scaleStr);
    if (scaleValue === null) return;
    const unit = this.selectedAnchorUnit();
    if (unit?.isWeight) {
      this.anchorQtyInput = this.formatCount(unit.qtyValue * scaleValue);
      return;
    }
    const parsed = parseIngredients(ingredient.originalContent, scaleStr, {
      targetSystem: getTargetSystem(this.unitSystem),
      decimalNotationMode: this.decimalNotationMode,
    });
    const measurement = getAnchorMeasurement(
      parsed[0]?.plaintextContent ?? "",
      this.decimalNotationMode,
    );
    if (!measurement) return;
    this.anchorQtyInput = measurement.qtyText;
  }

  private formatCount(value: number): string {
    return formatQuantity(value, this.decimalNotationMode, 2);
  }

  setPresetScale(scale: string) {
    this.scale = scale;
    this.refreshServingsFromScale();
    this.refreshAnchorQtyFromScale();
  }

  isPresetSelected(preset: string) {
    return this.toNumeric(this.scale) === this.toNumeric(preset);
  }

  onScaleInput() {
    this.refreshServingsFromScale();
    this.refreshAnchorQtyFromScale();
  }

  onUnitSystemChange() {
    this.anchorOptions = this.buildAnchorOptions();
    this.anchorUnit = this.selectedAnchorUnit()?.unit ?? "";
    this.refreshAnchorQtyFromScale();
  }

  onServingsInput() {
    if (this.originalServings === null) return;
    const desired = this.toNumeric(this.servingsInput);
    if (desired === null) return;
    this.setScaleFromNumber(desired / this.originalServings, {
      skipServings: true,
    });
  }

  onAnchorIngredientChange(index: number | null) {
    this.anchorIndex = index;
    if (index === null) {
      this.anchorQtyInput = "";
      return;
    }
    this.anchorUnit = this.selectedAnchor()?.units[0].unit ?? "";
    this.refreshAnchorQtyFromScale();
  }

  onAnchorUnitChange(unit: string) {
    this.anchorUnit = unit;
    this.refreshAnchorQtyFromScale();
  }

  onAnchorQtyInput() {
    const unit = this.selectedAnchorUnit();
    if (!unit) return;
    const desired = this.toNumeric(this.anchorQtyInput);
    if (desired === null) return;
    this.setScaleFromNumber(desired / unit.qtyValue, { skipAnchor: true });
  }

  selectedAnchor(): AnchorOption | undefined {
    if (this.anchorIndex === null) return undefined;
    return this.anchorOptions.find(
      (candidate) => candidate.index === this.anchorIndex,
    );
  }

  selectedAnchorUnit(): AnchorUnitOption | undefined {
    const units = this.selectedAnchor()?.units;
    return units?.find(({ unit }) => unit === this.anchorUnit) ?? units?.[0];
  }

  anchorQtyLabel(anchor: AnchorUnitOption) {
    if (anchor.unit) {
      return {
        key: "components.scaleRecipe.anchorQty",
        params: { unit: anchor.unit, originalQty: anchor.qtyText },
      };
    }
    return {
      key: "components.scaleRecipe.anchorQtyNoUnit",
      params: { originalQty: anchor.qtyText },
    };
  }

  private sanitizedScale(): string {
    const plain = localeToPlainNumber(this.scale, this.decimalNotationMode);
    try {
      if (fractionjs(plain).valueOf() <= 0) return "1";
      return plain;
    } catch {
      return "1";
    }
  }

  close() {
    this.modalCtrl.dismiss();
  }

  apply() {
    this.modalCtrl.dismiss({
      scale: this.sanitizedScale(),
      unitSystem: this.unitSystem,
    });
  }
}
