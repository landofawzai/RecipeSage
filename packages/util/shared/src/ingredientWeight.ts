import { parseUnit } from "./units";
import {
  type DecimalNotation,
  formatQuantity,
  localeToPlainMeasurement,
} from "./decimalNotation";
import {
  type AnchorMeasurement,
  getAnchorMeasurement,
  headerRegexp,
  joinPoundsAndOunces,
  leadingApproximationRegexp,
  replaceFractionsInText,
  stripIngredient,
  stripNewlines,
} from "./parsers";
import {
  getIngredientByKey,
  getIngredientGramsPerMl,
} from "./measurementConversion/conversions";
import { INGREDIENT_DENSITIES } from "./measurementConversion/ingredientDensities";

const ANCHOR_WEIGHT_UNITS = ["g", "kg", "oz", "lb"];

interface IngredientWeight {
  grams: number;
  /** The unit the recipe itself uses, or null for a weight worked out from a volume. */
  statedUnit: string | null;
}

const quantity = String.raw`\d+(?: \d+)?\/\d+|\d+(?:[.,]\d+)?`;

/** Matches a weight anywhere in a line, and the lower end of a range. */
const weightRegexp = new RegExp(
  String.raw`(${quantity})(?:(?: ?[-–—] ?| to )(?:${quantity}))?[ -]*(kilograms?|kilos?|kg|grams?|g|ounces?|oz|pounds?|lbs?)\b`,
  "i",
);

/** The text before a weight that restates a volume: "1 cup (about 240 g)". */
const restatesVolumeRegexp =
  /(?:[(/|]|\bor\b)\s*(?:about|approximately|approx\.?|~)?\s*$/i;

const packageRegexp =
  /\b(?:cans?|tins?|jars?|packages?|packets?|packs?|pkgs?|bags?|box|boxes|bottles?|cartons?|containers?|blocks?|tubs?)\b/i;

const wordsWithoutWeightRegexp =
  /\b(?:unsalted|salted|softened|cold|warm|hot|lukewarm|boiling|fresh|freshly|plain|organic|full fat|low fat|whole|extra virgin|light|sifted)\b/g;

/** Everyday names for entries in the density table, whose keys are more exact. */
const DENSITY_KEY_BY_NAME: Record<string, string> = {
  flour: "allPurposeFlour",
  sugar: "granulatedSugar",
  "white sugar": "granulatedSugar",
  "caster sugar": "superfineSugar",
  "brown sugar": "brownSugarPacked",
  "powdered sugar": "confectionersSugar",
  "icing sugar": "confectionersSugar",
  "heavy cream": "cream",
  "heavy whipping cream": "cream",
  "whipping cream": "cream",
  "coconut milk": "coconutMilkCanned",
  "cocoa powder": "cocoaUnsweetened",
  "unsweetened cocoa powder": "cocoaUnsweetened",
  "corn starch": "cornstarch",
  salt: "tableSalt",
  oats: "rolledOats",
};
for (const { key } of INGREDIENT_DENSITIES) {
  DENSITY_KEY_BY_NAME[key.replace(/[A-Z]/g, " $&").toLowerCase()] = key;
}

const tidyName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z]+/g, " ")
    .trim();

// shortcut: matches whole English names only, so "chopped walnuts" or a name in
// another language gets no weight. Extend DENSITY_KEY_BY_NAME when one is missed.
const getGramsPerMlByName = (ingredientName: string): number | null => {
  const name = tidyName(ingredientName);
  const key =
    DENSITY_KEY_BY_NAME[name] ??
    DENSITY_KEY_BY_NAME[tidyName(name.replace(wordsWithoutWeightRegexp, ""))];
  const density = key ? getIngredientByKey(key) : undefined;
  return density ? getIngredientGramsPerMl(density) : null;
};

const convertTo = (
  value: number | string,
  unit: string,
  targetUnit: string,
): number | null => {
  const converted = parseUnit(`${value} ${unit}`).to(targetUnit)?.value;
  return converted && converted > 0 ? converted : null;
};

const toStatedUnit = (unit: string): string => {
  if (/^k/i.test(unit)) return "kg";
  if (/^o/i.test(unit)) return "oz";
  if (/^[lp]/i.test(unit)) return "lb";
  return "g";
};

const getIngredientWeight = (
  ingredient: string,
  anchor: AnchorMeasurement | null,
  decimalNotationMode: DecimalNotation,
): IngredientWeight | null => {
  if (anchor?.unit) {
    const grams = convertTo(anchor.qtyValue, anchor.unit, "g");
    if (grams) return { grams, statedUnit: toStatedUnit(anchor.unit) };
  }
  const milliliters = anchor?.unit
    ? convertTo(anchor.qtyValue, anchor.unit, "ml")
    : null;

  const line = joinPoundsAndOunces(
    replaceFractionsInText(stripNewlines(ingredient)),
  )
    .trim()
    .replace(leadingApproximationRegexp, "");
  const match = line.match(weightRegexp);
  if (match) {
    const before = line.slice(0, match.index);
    const grams = convertTo(
      localeToPlainMeasurement(match[1], decimalNotationMode),
      match[2],
      "g",
    );
    const count = Number(line.match(/^\d+(?= )/)?.[0] ?? 1);
    const isPerItem =
      /\b(?:each|apiece)\b/i.test(line) ||
      /^\d+\s*[x×]?[\s(-]*$/i.test(before) ||
      packageRegexp.test(before);
    const isUsable = milliliters
      ? restatesVolumeRegexp.test(before)
      : !/\b(?:per|for each|for every)\b/i.test(before);
    if (grams && isUsable) {
      return {
        grams: isPerItem && !milliliters ? grams * count : grams,
        statedUnit: toStatedUnit(match[2]),
      };
    }
  }

  const gramsPerMl =
    milliliters && getGramsPerMlByName(stripIngredient(ingredient));
  if (!milliliters || !gramsPerMl) return null;
  return { grams: milliliters * gramsPerMl, statedUnit: null };
};

export interface AnchorUnitOption extends AnchorMeasurement {
  isWeight: boolean;
  /** True for a weight worked out from a volume and a typical density. */
  isEstimate: boolean;
}

/**
 * The units an ingredient line can be scaled by, each with the amount the
 * recipe calls for. The first is the best default: a weight when the recipe
 * gives one, otherwise the line's own unit.
 */
export const getAnchorUnitOptions = (
  ingredient: string,
  decimalNotationMode: DecimalNotation,
): AnchorUnitOption[] => {
  if (headerRegexp.test(stripNewlines(ingredient).trim())) return [];

  const anchor = getAnchorMeasurement(ingredient, decimalNotationMode);
  const weight = getIngredientWeight(ingredient, anchor, decimalNotationMode);
  const isAnchorWeight =
    !!anchor?.unit && !!convertTo(anchor.qtyValue, anchor.unit, "g");

  const own: AnchorUnitOption[] =
    anchor && !isAnchorWeight
      ? [{ ...anchor, isWeight: false, isEstimate: false }]
      : [];
  if (!weight) return own;

  const weights = ANCHOR_WEIGHT_UNITS.map((unit) => {
    const qtyValue = convertTo(weight.grams, "g", unit) ?? 0;
    return {
      unit,
      qtyValue,
      qtyText: formatQuantity(qtyValue, decimalNotationMode, 2),
      isWeight: true,
      isEstimate: weight.statedUnit === null,
    };
  }).sort(
    (a, b) =>
      Number(b.unit === weight.statedUnit) -
      Number(a.unit === weight.statedUnit),
  );
  return weight.statedUnit ? [...weights, ...own] : [...own, ...weights];
};
