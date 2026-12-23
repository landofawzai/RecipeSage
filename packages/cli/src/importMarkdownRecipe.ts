import { prisma } from "@recipesage/prisma";
import { importStandardizedRecipes } from "@recipesage/util/server/db";
import { parseMarkdownRecipe } from "@recipesage/util/shared";

/** Adds one recipe, written as formatted text (such as a recipe saved in an AI chat), to an account. */
export const importMarkdownRecipe = async (args: {
  email: string;
  markdown: string;
  label?: string;
}) => {
  const user = await prisma.user.findUnique({
    where: { email: args.email },
  });
  if (!user) throw new Error("No user found with that email address");

  const recipe = parseMarkdownRecipe(args.markdown);
  if (!recipe.title || (!recipe.ingredients && !recipe.instructions)) {
    throw new Error("The text was not recognized as a recipe");
  }

  await importStandardizedRecipes(
    user.id,
    [{ recipe, labels: args.label ? [args.label] : [], images: [] }],
    "en-us",
    undefined,
  );

  console.log(`Imported: ${recipe.title}`);
};
