import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";

export const getDeletedRecipes = authenticatedProcedure
  .meta({
    openapi: {
      method: "GET",
      path: "/recipes/getDeletedRecipes",
      tags: ["recipes"],
      summary:
        "List the recipes you have deleted whose versions are still kept, most recently deleted first",
      protect: true,
    },
  })
  .output(
    z.array(
      z.object({
        recipeId: z.uuid(),
        title: z.string(),
        deletedAt: z.date(),
        versionCount: z.number(),
      }),
    ),
  )
  .query(async ({ ctx }) => {
    // The newest version of a deleted recipe is the text it had when it was deleted
    const rows = await prisma.$queryRaw<
      {
        recipeId: string;
        title: string;
        deletedAt: Date;
        versionCount: number;
      }[]
    >`
      SELECT DISTINCT ON (v."recipeId")
        v."recipeId",
        v."title",
        v."createdAt" AS "deletedAt",
        (count(*) OVER (PARTITION BY v."recipeId"))::int AS "versionCount"
      FROM "RecipeVersions" v
      WHERE v."userId" = ${ctx.session.userId}::uuid
        AND NOT EXISTS (SELECT 1 FROM "Recipes" r WHERE r."id" = v."recipeId")
      ORDER BY v."recipeId", v."createdAt" DESC
    `;

    return rows.sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime());
  });
