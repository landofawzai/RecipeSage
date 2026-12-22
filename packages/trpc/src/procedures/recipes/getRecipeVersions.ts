import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";

export const getRecipeVersions = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipes/getRecipeVersions",
      tags: ["recipes"],
      summary:
        "Fetch the earlier versions of one of your recipes, newest first. Also works for a recipe you have deleted",
      protect: true,
    },
  })
  .input(
    z.object({
      recipeId: z.uuid(),
    }),
  )
  .output(
    z.array(
      z.object({
        id: z.uuid(),
        title: z.string(),
        description: z.string(),
        yield: z.string(),
        activeTime: z.string(),
        totalTime: z.string(),
        source: z.string(),
        url: z.string(),
        notes: z.string(),
        ingredients: z.string(),
        instructions: z.string(),
        rating: z.number().nullable(),
        lastMadeAt: z.date().nullable(),
        nutrition: z.record(
          z.string(),
          z.union([z.string(), z.number()]).nullable(),
        ),
        writtenAt: z.date(),
        createdAt: z.date(),
      }),
    ),
  )
  .query(async ({ ctx, input }) => {
    // shortcut: every version is returned, add paging if a recipe ever collects thousands
    const versions = await prisma.recipeVersion.findMany({
      where: {
        recipeId: input.recipeId,
        userId: ctx.session.userId,
      },
      omit: {
        recipeId: true,
        userId: true,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    // The trigger always writes an object of nutrition fields; the output schema checks it
    return versions.map((version) => ({
      ...version,
      nutrition: version.nutrition as Record<string, string | number | null>,
    }));
  });
