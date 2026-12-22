-- Versions also keep the nutrition facts, the rating and the last-made date
ALTER TABLE "RecipeVersions"
  ADD COLUMN "rating" INTEGER,
  ADD COLUMN "lastMadeAt" DATE,
  ADD COLUMN "nutrition" JSONB NOT NULL DEFAULT '{}';

-- Every nutrition column of a recipe as one value, so a nutrition column added later is kept too
CREATE FUNCTION recipes_nutrition(r "Recipes") RETURNS jsonb AS $$
  SELECT coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
  FROM jsonb_each(to_jsonb(r))
  WHERE key LIKE 'nutrition%'
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION recipes_save_version() RETURNS trigger AS $$
BEGIN
  -- When a whole account is deleted its recipes go with it, and there is no owner left to keep them for
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM "Users" WHERE "id" = OLD."userId") THEN
    RETURN NULL;
  END IF;

  INSERT INTO "RecipeVersions" (
    "id", "recipeId", "userId", "title", "description", "yield", "activeTime", "totalTime",
    "source", "url", "notes", "ingredients", "instructions", "rating", "lastMadeAt", "nutrition", "writtenAt"
  ) VALUES (
    gen_random_uuid(), OLD."id", OLD."userId", OLD."title", OLD."description", OLD."yield", OLD."activeTime", OLD."totalTime",
    OLD."source", OLD."url", OLD."notes", OLD."ingredients", OLD."instructions", OLD."rating", OLD."lastMadeAt",
    recipes_nutrition(OLD), OLD."updatedAt"
  );
  RETURN NULL;
END
$$ LANGUAGE plpgsql;

-- A change to nutrition alone now keeps a version too. Rating and last-made changes still do not.
DROP TRIGGER recipes_save_version ON "Recipes";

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
  OR recipes_nutrition(OLD) IS DISTINCT FROM recipes_nutrition(NEW)
)
EXECUTE FUNCTION recipes_save_version();
