import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  AlertController,
  ModalController,
  ToastController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { ServerActionsService } from "../../../services/server-actions.service";
import type { RouterOutputs } from "../../../services/server-actions/actions-base";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonContent,
  IonFooter,
  IonButton,
  IonIcon,
  IonLabel,
  IonList,
  IonItem,
  IonSpinner,
} from "@ionic/angular";
import {
  chevronDownOutline,
  chevronForwardOutline,
  closeOutline,
  refreshOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

type RecipeVersion = RouterOutputs["recipes"]["getRecipeVersions"][number];

@Component({
  standalone: true,
  selector: "page-recipe-versions-modal",
  templateUrl: "recipe-versions-modal.page.html",
  styleUrls: ["recipe-versions-modal.page.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    ...SHARED_UI_IMPORTS,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonFooter,
    IonButton,
    IonIcon,
    IonLabel,
    IonList,
    IonItem,
    IonSpinner,
  ],
})
export class RecipeVersionsModalPage {
  constructor() {
    addIcons({
      chevronDownOutline,
      chevronForwardOutline,
      closeOutline,
      refreshOutline,
    });
  }

  private modalCtrl = inject(ModalController);
  private alertCtrl = inject(AlertController);
  private toastCtrl = inject(ToastController);
  private translate = inject(TranslateService);
  private serverActionsService = inject(ServerActionsService);

  @Input({
    required: true,
  })
  recipeId!: string;

  versions: RecipeVersion[] | undefined;
  openVersionId: string | undefined;
  restoring = false;

  async ionViewWillEnter() {
    this.versions =
      (await this.serverActionsService.recipes.getRecipeVersions({
        recipeId: this.recipeId,
      })) || [];
  }

  formatDate(date: Date) {
    return new Date(date).toLocaleString();
  }

  toggle(version: RecipeVersion) {
    this.openVersionId =
      this.openVersionId === version.id ? undefined : version.id;
  }

  async restore(version: RecipeVersion) {
    const alert = await this.alertCtrl.create({
      header: this.translate.instant(
        "pages.recipeVersionsModal.restoreConfirm.header",
      ),
      message: this.translate.instant(
        "pages.recipeVersionsModal.restoreConfirm.message",
      ),
      buttons: [
        {
          text: this.translate.instant("generic.cancel"),
          role: "cancel",
        },
        {
          text: this.translate.instant("pages.recipeVersionsModal.restore"),
          role: "confirm",
        },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== "confirm") return;

    this.restoring = true;
    // Saving it as a normal edit keeps the text it replaces as a version too
    const response = await this.serverActionsService.recipes.updateRecipe({
      id: this.recipeId,
      title: version.title,
      description: version.description,
      yield: version.yield,
      activeTime: version.activeTime,
      totalTime: version.totalTime,
      source: version.source,
      url: version.url,
      notes: version.notes,
      ingredients: version.ingredients,
      instructions: version.instructions,
    });
    this.restoring = false;
    if (!response) return;

    const toast = await this.toastCtrl.create({
      message: this.translate.instant("pages.recipeVersionsModal.restored"),
      duration: 2000,
    });
    toast.present();
    this.modalCtrl.dismiss();
  }

  close() {
    this.modalCtrl.dismiss();
  }
}
