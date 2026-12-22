import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";

// shortcut: versions are kept forever and the newest 100 are returned, add paging or pruning if a recipe ever gets near that
const MAX_VERSIONS = 100;

export const getRecipeVersions = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipes/getRecipeVersions",
      tags: ["recipes"],
      summary:
        "Fetch the earlier versions of one of your recipes, newest first",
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
        writtenAt: z.date(),
        createdAt: z.date(),
      }),
    ),
  )
  .query(async ({ ctx, input }) => {
    const recipe = await prisma.recipe.findFirst({
      where: {
        id: input.recipeId,
        userId: ctx.session.userId,
      },
      select: {
        id: true,
      },
    });

    if (!recipe) {
      throw new TRPCError({
        message: "Recipe not found",
        code: "NOT_FOUND",
      });
    }

    return prisma.recipeVersion.findMany({
      where: {
        recipeId: recipe.id,
      },
      omit: {
        recipeId: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: MAX_VERSIONS,
    });
  });
