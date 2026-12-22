import { prisma } from "@recipesage/prisma";
import { recipeFactory } from "@recipesage/util/server/general";
import { test } from "../../testutils";

describe("getRecipeVersions", () => {
  describe("success", () => {
    test("returns the text a recipe had before each change, newest first", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          title: "First title",
          ingredients: "1 cup flour",
        },
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        title: "Second title",
      });
      await trpc.recipes.updateRecipe({
        id: recipe.id,
        ingredients: "2 cups flour",
      });

      const versions = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });

      expect(
        versions.map((version) => [version.title, version.ingredients]),
      ).toEqual([
        ["Second title", "1 cup flour"],
        ["First title", "1 cup flour"],
      ]);
    });

    test("does not keep a version when the text stays the same", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
        },
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        rating: 4,
        lastMadeAt: "2026-12-22",
        title: recipe.title,
      });

      const versions = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });
      expect(versions).toEqual([]);
    });

    test("keeps a version when only the nutrition changes", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          nutritionCalories: 200,
          nutritionOtherDetails: "old details",
        },
      });

      await trpc.recipes.updateRecipe({
        id: recipe.id,
        nutritionCalories: 150,
      });

      const versions = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });
      expect(versions).toHaveLength(1);
      expect(versions[0].nutrition).toMatchObject({
        nutritionCalories: 200,
        nutritionOtherDetails: "old details",
        nutritionProtein: null,
      });
    });

    test("keeps the rating and nutrition of a deleted recipe", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          rating: 4,
          nutritionProtein: 12.5,
        },
      });
      await trpc.recipes.deleteRecipe({ id: recipe.id });

      const [version] = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });
      expect(version.rating).toEqual(4);
      expect(version.nutrition.nutritionProtein).toEqual(12.5);
    });

    test("lists a deleted recipe only for its owner", async ({
      trpc,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user2.id),
        },
      });
      await prisma.recipe.delete({ where: { id: recipe.id } });

      expect(await trpc.recipes.getDeletedRecipes()).toEqual([]);
    });

    test("keeps every version, and the last text, when the recipe is deleted", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          title: "First title",
        },
      });
      await trpc.recipes.updateRecipe({
        id: recipe.id,
        title: "Last title",
      });
      await trpc.recipes.deleteRecipe({
        id: recipe.id,
      });

      const versions = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });
      expect(versions.map((version) => version.title)).toEqual([
        "Last title",
        "First title",
      ]);

      const deleted = await trpc.recipes.getDeletedRecipes();
      expect(deleted).toMatchObject([
        { recipeId: recipe.id, title: "Last title", versionCount: 2 },
      ]);
    });

    test("deletes one version only when asked, and leaves the others", async ({
      trpc,
      user,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user.id),
          title: "First title",
        },
      });
      await trpc.recipes.updateRecipe({ id: recipe.id, title: "Second" });
      await trpc.recipes.updateRecipe({ id: recipe.id, title: "Third" });
      const [newest, oldest] = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });

      await trpc.recipes.deleteRecipeVersion({ id: oldest.id });

      const versions = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });
      expect(versions.map((version) => version.id)).toEqual([newest.id]);
    });

    test("lets a whole account be deleted, history included", async ({
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user2.id),
        },
      });
      await prisma.recipe.update({
        where: { id: recipe.id },
        data: { title: "Changed" },
      });

      // The recipes go by cascade here, which is the case the trigger must not block
      await prisma.user.delete({ where: { id: user2.id } });

      expect(
        await prisma.recipeVersion.count({ where: { recipeId: recipe.id } }),
      ).toEqual(0);
    });
  });

  describe("error", () => {
    test("shows nothing for a recipe that belongs to someone else", async ({
      trpc,
      user2,
    }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user2.id),
        },
      });
      await prisma.recipe.update({
        where: { id: recipe.id },
        data: { title: "Changed" },
      });

      const versions = await trpc.recipes.getRecipeVersions({
        recipeId: recipe.id,
      });
      expect(versions).toEqual([]);
    });

    test("does not delete someone else's version", async ({ trpc, user2 }) => {
      const recipe = await prisma.recipe.create({
        data: {
          ...recipeFactory(user2.id),
        },
      });
      await prisma.recipe.update({
        where: { id: recipe.id },
        data: { title: "Changed" },
      });
      const version = await prisma.recipeVersion.findFirstOrThrow({
        where: { recipeId: recipe.id },
      });

      await expect(
        trpc.recipes.deleteRecipeVersion({ id: version.id }),
      ).rejects.toThrow("Version not found");
      expect(
        await prisma.recipeVersion.count({ where: { id: version.id } }),
      ).toEqual(1);
    });
  });
});
