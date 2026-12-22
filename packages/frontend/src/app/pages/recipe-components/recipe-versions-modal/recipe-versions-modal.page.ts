import {
  Component,
  Input,
  inject,
  ChangeDetectionStrategy,
} from "@angular/core";
import {
  AlertController,
  ModalController,
  NavController,
  ToastController,
} from "@ionic/angular";
import { TranslateService } from "@ngx-translate/core";
import { SHARED_UI_IMPORTS } from "../../../providers/shared-ui.provider";
import { ServerActionsService } from "../../../services/server-actions.service";
import { RouteMap } from "../../../services/util.service";
import type { RouterOutputs } from "../../../services/server-actions/actions-base";
import {
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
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
  arrowBackOutline,
  chevronDownOutline,
  chevronForwardOutline,
  closeOutline,
  copyOutline,
  refreshOutline,
  trashOutline,
} from "ionicons/icons";
import { addIcons } from "ionicons";

type RecipeVersion = RouterOutputs["recipes"]["getRecipeVersions"][number];
type DeletedRecipe = RouterOutputs["recipes"]["getDeletedRecipes"][number];

/**
 * The earlier versions of one recipe. Opened without a recipe, it lists the deleted recipes whose text is
 * still kept, and shows the versions of the one picked.
 */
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
    IonButtons,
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
      arrowBackOutline,
      chevronDownOutline,
      chevronForwardOutline,
      closeOutline,
      copyOutline,
      refreshOutline,
      trashOutline,
    });
  }

  private modalCtrl = inject(ModalController);
  private alertCtrl = inject(AlertController);
  private toastCtrl = inject(ToastController);
  private navCtrl = inject(NavController);
  private translate = inject(TranslateService);
  private serverActionsService = inject(ServerActionsService);

  /** Leave out to list deleted recipes */
  @Input()
  recipeId?: string;

  deletedRecipes: DeletedRecipe[] | undefined;
  /** The recipe whose versions are on screen */
  viewingRecipeId: string | undefined;
  versions: RecipeVersion[] | undefined;
  openVersionId: string | undefined;
  /** The last load got no answer (offline, or the server could not be reached) */
  loadFailed = false;
  busy = false;

  ionViewWillEnter() {
    if (this.recipeId) this.loadVersions(this.recipeId);
    else this.loadDeletedRecipes();
  }

  async loadDeletedRecipes() {
    this.viewingRecipeId = undefined;
    this.versions = undefined;
    const deletedRecipes =
      await this.serverActionsService.recipes.getDeletedRecipes();
    this.loadFailed = !deletedRecipes;
    this.deletedRecipes = deletedRecipes || [];
  }

  async loadVersions(recipeId: string) {
    this.viewingRecipeId = recipeId;
    this.versions = undefined;
    const versions = await this.serverActionsService.recipes.getRecipeVersions({
      recipeId,
    });
    // A slow answer for a recipe the user has already left
    if (this.viewingRecipeId !== recipeId) return;
    this.loadFailed = !versions;
    this.versions = versions || [];
  }

  nutritionEntries(version: RecipeVersion) {
    return Object.entries(version.nutrition).filter(
      ([, value]) => value !== null && value !== "",
    );
  }

  formatDate(date: Date) {
    return new Date(date).toLocaleString();
  }

  toggle(version: RecipeVersion) {
    this.openVersionId =
      this.openVersionId === version.id ? undefined : version.id;
  }

  private async confirm(name: "restore" | "delete") {
    const alert = await this.alertCtrl.create({
      header: this.translate.instant(
        `pages.recipeVersionsModal.${name}Confirm.header`,
      ),
      message: this.translate.instant(
        `pages.recipeVersionsModal.${name}Confirm.message`,
      ),
      buttons: [
        {
          text: this.translate.instant("generic.cancel"),
          role: "cancel",
        },
        {
          text: this.translate.instant(`pages.recipeVersionsModal.${name}`),
          role: "confirm",
        },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    return role === "confirm";
  }

  private async toast(key: string) {
    const toast = await this.toastCtrl.create({
      message: this.translate.instant(key),
      duration: 2000,
    });
    toast.present();
  }

  private text(version: RecipeVersion) {
    return {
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
      // Keyed by the recipe's own field names; the server ignores any it does not know
      ...version.nutrition,
    };
  }

  async restore(version: RecipeVersion) {
    if (!this.recipeId || !(await this.confirm("restore"))) return;

    this.busy = true;
    // Saving it as a normal edit keeps the text it replaces as a version too
    const response = await this.serverActionsService.recipes.updateRecipe({
      id: this.recipeId,
      ...this.text(version),
    });
    this.busy = false;
    if (!response) return;

    this.toast("pages.recipeVersionsModal.restored");
    this.modalCtrl.dismiss();
  }

  async saveAsNew(version: RecipeVersion) {
    this.busy = true;
    const response = await this.serverActionsService.recipes.createRecipe({
      ...this.text(version),
      rating: version.rating || null,
      lastMadeAt: version.lastMadeAt
        ? new Date(version.lastMadeAt).toISOString().slice(0, 10)
        : null,
      folder: "main",
      labelIds: [],
      imageIds: [],
    });
    this.busy = false;
    if (!response) return;

    this.toast("pages.recipeVersionsModal.savedAsNew");
    await this.modalCtrl.dismiss();
    this.navCtrl.navigateForward(RouteMap.RecipePage.getPath(response.id));
  }

  async deleteVersion(version: RecipeVersion) {
    if (!this.viewingRecipeId || !(await this.confirm("delete"))) return;

    this.busy = true;
    const response =
      await this.serverActionsService.recipes.deleteRecipeVersion({
        id: version.id,
      });
    this.busy = false;
    if (!response) return;

    this.toast("pages.recipeVersionsModal.deletedVersion");
    await this.loadVersions(this.viewingRecipeId);
    // A deleted recipe with no versions left has nothing more to show
    if (!this.recipeId && !this.versions?.length) this.loadDeletedRecipes();
  }

  close() {
    this.modalCtrl.dismiss();
  }
}
