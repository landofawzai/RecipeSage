import { prisma } from "@recipesage/prisma";
import { authenticatedProcedure } from "../../trpc";
import { z } from "zod";
import { TRPCError } from "@trpc/server";

export const deleteRecipeVersion = authenticatedProcedure
  .meta({
    openapi: {
      method: "POST",
      path: "/recipes/deleteRecipeVersion",
      tags: ["recipes"],
      summary: "Permanently delete one earlier version of a recipe",
      protect: true,
    },
  })
  .input(
    z.object({
      id: z.uuid(),
    }),
  )
  .output(
    z.object({
      id: z.uuid(),
    }),
  )
  .mutation(async ({ ctx, input }) => {
    const { count } = await prisma.recipeVersion.deleteMany({
      where: {
        id: input.id,
        userId: ctx.session.userId,
      },
    });

    if (!count) {
      throw new TRPCError({
        message: "Version not found",
        code: "NOT_FOUND",
      });
    }

    return { id: input.id };
  });
