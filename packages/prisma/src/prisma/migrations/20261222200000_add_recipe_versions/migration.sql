-- Keeps the previous text of a recipe each time its text changes, whichever way the change is made
CREATE TABLE "RecipeVersions" (
    "id" UUID NOT NULL,
    "recipeId" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "yield" TEXT NOT NULL DEFAULT '',
    "activeTime" TEXT NOT NULL DEFAULT '',
    "totalTime" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT '',
    "url" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "ingredients" TEXT NOT NULL DEFAULT '',
    "instructions" TEXT NOT NULL DEFAULT '',
    "writtenAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecipeVersions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "recipe_versions_recipe_id_created_at" ON "RecipeVersions"("recipeId", "createdAt" DESC);

ALTER TABLE "RecipeVersions" ADD CONSTRAINT "RecipeVersions_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE FUNCTION recipes_save_version() RETURNS trigger AS $$
BEGIN
  INSERT INTO "RecipeVersions" (
    "id", "recipeId", "title", "description", "yield", "activeTime", "totalTime",
    "source", "url", "notes", "ingredients", "instructions", "writtenAt"
  ) VALUES (
    gen_random_uuid(), OLD."id", OLD."title", OLD."description", OLD."yield", OLD."activeTime", OLD."totalTime",
    OLD."source", OLD."url", OLD."notes", OLD."ingredients", OLD."instructions", OLD."updatedAt"
  );
  RETURN NULL;
END
$$ LANGUAGE plpgsql;

-- Not for changes that leave the text alone (rating, last made, folder, sync marks)
CREATE TRIGGER recipes_save_version AFTER UPDATE ON "Recipes"
FOR EACH ROW
WHEN (
  OLD."title" IS DISTINCT FROM NEW."title"
  OR OLD."description" IS DISTINCT FROM NEW."description"
  OR OLD."yield" IS DISTINCT FROM NEW."yield"
  OR OLD."activeTime" IS DISTINCT FROM NEW."activeTime"
  OR OLD."totalTime" IS DISTINCT FROM NEW."totalTime"
  OR OLD."source" IS DISTINCT FROM NEW."source"
  OR OLD."url" IS DISTINCT FROM NEW."url"
  OR OLD."notes" IS DISTINCT FROM NEW."notes"
  OR OLD."ingredients" IS DISTINCT FROM NEW."ingredients"
  OR OLD."instructions" IS DISTINCT FROM NEW."instructions"
)
EXECUTE FUNCTION recipes_save_version();
