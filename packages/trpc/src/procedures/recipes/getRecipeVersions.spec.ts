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
  });

  describe("error", () => {
    test("throws for a recipe that belongs to someone else", async ({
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

      await expect(
        trpc.recipes.getRecipeVersions({
          recipeId: recipe.id,
        }),
      ).rejects.toThrow("Recipe not found");
    });
  });
});
