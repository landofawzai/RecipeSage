-- Versions now belong to the user and outlive their recipe: a version goes only when its owner deletes it (or the whole account)
ALTER TABLE "RecipeVersions" ADD COLUMN "userId" UUID;

UPDATE "RecipeVersions" v SET "userId" = r."userId" FROM "Recipes" r WHERE r."id" = v."recipeId";

ALTER TABLE "RecipeVersions" ALTER COLUMN "userId" SET NOT NULL;

ALTER TABLE "RecipeVersions" ADD CONSTRAINT "RecipeVersions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "Users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- recipeId stays as the id the recipe had, also after the recipe is gone
ALTER TABLE "RecipeVersions" DROP CONSTRAINT "RecipeVersions_recipeId_fkey";

DROP INDEX "recipe_versions_recipe_id_created_at";

CREATE INDEX "recipe_versions_user_id_recipe_id_created_at" ON "RecipeVersions"("userId", "recipeId", "createdAt" DESC);

CREATE OR REPLACE FUNCTION recipes_save_version() RETURNS trigger AS $$
BEGIN
  -- When a whole account is deleted its recipes go with it, and there is no owner left to keep them for
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM "Users" WHERE "id" = OLD."userId") THEN
    RETURN NULL;
  END IF;

  INSERT INTO "RecipeVersions" (
    "id", "recipeId", "userId", "title", "description", "yield", "activeTime", "totalTime",
    "source", "url", "notes", "ingredients", "instructions", "writtenAt"
  ) VALUES (
    gen_random_uuid(), OLD."id", OLD."userId", OLD."title", OLD."description", OLD."yield", OLD."activeTime", OLD."totalTime",
    OLD."source", OLD."url", OLD."notes", OLD."ingredients", OLD."instructions", OLD."updatedAt"
  );
  RETURN NULL;
END
$$ LANGUAGE plpgsql;

-- A deleted recipe's last text is kept as its final version
CREATE TRIGGER recipes_save_version_on_delete AFTER DELETE ON "Recipes"
FOR EACH ROW
EXECUTE FUNCTION recipes_save_version();
