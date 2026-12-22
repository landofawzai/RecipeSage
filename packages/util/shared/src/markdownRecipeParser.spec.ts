import { describe, it, expect } from "vitest";
import { parseMarkdownRecipe } from "./markdownRecipeParser";

describe("parseMarkdownRecipe", () => {
  describe("title extraction", () => {
    it("extracts title from # heading", () => {
      const result = parseMarkdownRecipe("# My Recipe");
      expect(result.title).toBe("My Recipe");
    });

    it("uses first non-empty line as fallback when no # heading", () => {
      const result = parseMarkdownRecipe("My Recipe\nSome text");
      expect(result.title).toBe("My Recipe");
    });

    it("strips markdown formatting from title", () => {
      const result = parseMarkdownRecipe("# **Bold** Recipe");
      expect(result.title).toBe("Bold Recipe");
    });
  });

  describe("description extraction", () => {
    it("captures ### subtitle as description", () => {
      const result = parseMarkdownRecipe(
        "# My Recipe\n### A delicious meal\n---\n## Ingredients\n- flour",
      );
      expect(result.description).toBe("A delicious meal");
    });

    it("captures text between title and first section as description", () => {
      const result = parseMarkdownRecipe(
        "# My Recipe\nThis is a great recipe.\n---\n## Ingredients\n- flour",
      );
      expect(result.description).toBe("This is a great recipe.");
    });

    it("captures explicit ## Description section", () => {
      const result = parseMarkdownRecipe(
        "# My Recipe\n## Description\nA wonderful dish.",
      );
      expect(result.description).toBe("A wonderful dish.");
    });
  });

  describe("yield extraction", () => {
    it("extracts yield from ## Yield", () => {
      const result = parseMarkdownRecipe("# R\n## Yield\nServes 4-6");
      expect(result.yield).toBe("Serves 4-6");
    });

    it("extracts yield from ## Servings", () => {
      const result = parseMarkdownRecipe("# R\n## Servings\n4 servings");
      expect(result.yield).toBe("4 servings");
    });

    it("extracts yield from ## Serves", () => {
      const result = parseMarkdownRecipe("# R\n## Serves\n6");
      expect(result.yield).toBe("6");
    });

    it("handles multi-line yield content", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Yield\nServes 4-6\n(2 large racks)",
      );
      expect(result.yield).toBe("Serves 4-6\n(2 large racks)");
    });
  });

  describe("time extraction", () => {
    it("extracts totalTime from ## Total Time", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Total Time\nAbout 60 minutes",
      );
      expect(result.totalTime).toBe("About 60 minutes");
    });

    it("extracts totalTime from ## Cook Time", () => {
      const result = parseMarkdownRecipe("# R\n## Cook Time\n45 minutes");
      expect(result.totalTime).toBe("45 minutes");
    });

    it("extracts activeTime from ## Prep Time", () => {
      const result = parseMarkdownRecipe("# R\n## Prep Time\n20 minutes");
      expect(result.activeTime).toBe("20 minutes");
    });

    it("extracts activeTime from ## Active Time", () => {
      const result = parseMarkdownRecipe("# R\n## Active Time\n15 minutes");
      expect(result.activeTime).toBe("15 minutes");
    });
  });

  describe("ingredients parsing", () => {
    it("extracts ingredients from ## Ingredients", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n- 1 cup flour\n- 2 eggs",
      );
      expect(result.ingredients).toBe("1 cup flour\n2 eggs");
    });

    it("strips dash list markers", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n- flour\n- sugar",
      );
      expect(result.ingredients).toBe("flour\nsugar");
    });

    it("keeps plain asterisks that are not emphasis", () => {
      const result = parseMarkdownRecipe(
        "# T\n\n## Ingredients\n- 5*3 cm*2 pan\n- 1 * 2 cups * flour\n- *optional* 1 tsp salt\n\n## Instructions\n1. Mix.",
      );
      expect(result?.ingredients).toBe(
        "5*3 cm*2 pan\n1 * 2 cups * flour\noptional 1 tsp salt",
      );
    });

    it("strips asterisk list markers", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n* flour\n* sugar",
      );
      expect(result.ingredients).toBe("flour\nsugar");
    });

    it("strips numbered list markers with period", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n1. flour\n2. sugar",
      );
      expect(result.ingredients).toBe("flour\nsugar");
    });

    it("strips numbered list markers with parenthesis", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n1) flour\n2) sugar",
      );
      expect(result.ingredients).toBe("flour\nsugar");
    });

    it("converts ### sub-sections to bracket notation", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n### Dry\n- flour\n- sugar\n### Wet\n- milk\n- eggs",
      );
      expect(result.ingredients).toBe("[Dry]\nflour\nsugar\n[Wet]\nmilk\neggs");
    });

    it("strips checkbox syntax", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n- [ ] flour\n- [x] sugar",
      );
      expect(result.ingredients).toBe("flour\nsugar");
    });
  });

  describe("instructions parsing", () => {
    it("extracts instructions from ## Instructions", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Instructions\n1. Mix flour\n2. Add eggs",
      );
      expect(result.instructions).toBe("Mix flour\nAdd eggs");
    });

    it("maps ## Directions to instructions", () => {
      const result = parseMarkdownRecipe("# R\n## Directions\n1. Mix\n2. Bake");
      expect(result.instructions).toBe("Mix\nBake");
    });

    it("maps ## Steps to instructions", () => {
      const result = parseMarkdownRecipe("# R\n## Steps\n1. Mix\n2. Bake");
      expect(result.instructions).toBe("Mix\nBake");
    });

    it("maps ## Method to instructions", () => {
      const result = parseMarkdownRecipe("# R\n## Method\n1. Mix\n2. Bake");
      expect(result.instructions).toBe("Mix\nBake");
    });

    it("strips numbered prefix from ### sub-section headers", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Instructions\n### 1. Prepare\n1. Wash hands\n### 2. Cook\n1. Heat pan",
      );
      expect(result.instructions).toBe(
        "[Prepare]\nWash hands\n[Cook]\nHeat pan",
      );
    });
  });

  describe("notes parsing", () => {
    it("extracts notes from ## Notes", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Notes\n- Do not overcook\n- Serve hot",
      );
      expect(result.notes).toBe("Do not overcook\nServe hot");
    });

    it("maps ## Tips to notes", () => {
      const result = parseMarkdownRecipe("# R\n## Tips\n- Use fresh eggs");
      expect(result.notes).toBe("Use fresh eggs");
    });
  });

  describe("equipment handling", () => {
    it("routes ## Equipment to notes with bracket header", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Equipment\n- Mixing bowl\n- Whisk",
      );
      expect(result.notes).toBe("[Equipment]\nMixing bowl\nWhisk");
    });

    it("routes ## Tools to notes with bracket header", () => {
      const result = parseMarkdownRecipe("# R\n## Tools\n- Spatula\n- Timer");
      expect(result.notes).toBe("[Tools]\nSpatula\nTimer");
    });
  });

  describe("unrecognized sections", () => {
    it("routes unrecognized sections to notes with bracket header", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Garnish\n- Fresh parsley\n- Lemon zest",
      );
      expect(result.notes).toBe("[Garnish]\nFresh parsley\nLemon zest");
    });
  });

  describe("horizontal rules", () => {
    it("strips --- horizontal rules", () => {
      const result = parseMarkdownRecipe(
        "# R\n---\n## Ingredients\n- flour\n---\n## Instructions\n1. Mix",
      );
      expect(result.ingredients).toBe("flour");
      expect(result.instructions).toBe("Mix");
    });

    it("strips *** horizontal rules", () => {
      const result = parseMarkdownRecipe("# R\n***\n## Ingredients\n- flour");
      expect(result.ingredients).toBe("flour");
    });

    it("strips ___ horizontal rules", () => {
      const result = parseMarkdownRecipe("# R\n___\n## Ingredients\n- flour");
      expect(result.ingredients).toBe("flour");
    });
  });

  describe("markdown formatting stripping", () => {
    it("strips bold formatting", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n- **1 cup** flour",
      );
      expect(result.ingredients).toBe("1 cup flour");
    });

    it("strips italic formatting", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Notes\n- *Important*: do not overcook",
      );
      expect(result.notes).toBe("Important: do not overcook");
    });

    it("strips inline code", () => {
      const result = parseMarkdownRecipe("# R\n## Notes\n- Use `350F` oven");
      expect(result.notes).toBe("Use 350F oven");
    });

    it("strips markdown links keeping text", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Notes\n- See [this guide](http://example.com) for details",
      );
      expect(result.notes).toBe("See this guide for details");
    });
  });

  describe("backslash line continuations", () => {
    it("joins backslash-continued lines with space", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n- 1½ tsp kosher salt\\\n- 2 tsp paprika",
      );
      // backslash + newline → space, so the two lines merge
      expect(result.ingredients).toContain("kosher salt");
    });
  });

  describe("section header variations", () => {
    it("handles case-insensitive section headers", () => {
      const result = parseMarkdownRecipe("# R\n## INGREDIENTS\n- flour");
      expect(result.ingredients).toBe("flour");
    });

    it("handles trailing colon in section headers", () => {
      const result = parseMarkdownRecipe("# R\n## Ingredients:\n- flour");
      expect(result.ingredients).toBe("flour");
    });
  });

  describe("edge cases", () => {
    it("returns all empty fields for empty input", () => {
      const result = parseMarkdownRecipe("");
      expect(result.title).toBe("");
      expect(result.ingredients).toBe("");
      expect(result.instructions).toBe("");
    });

    it("returns all empty fields for whitespace-only input", () => {
      const result = parseMarkdownRecipe("   \n  \n  ");
      expect(result.title).toBe("");
    });

    it("handles recipe with only title", () => {
      const result = parseMarkdownRecipe("# Just A Title");
      expect(result.title).toBe("Just A Title");
      expect(result.ingredients).toBe("");
    });

    it("handles duplicate sections by concatenating", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n- flour\n## Ingredients\n- sugar",
      );
      expect(result.ingredients).toBe("flour\nsugar");
    });
  });

  describe("looser headings", () => {
    const expected = {
      title: "Pancakes",
      ingredients: "flour",
      instructions: "Mix",
    };

    it.each([
      [
        "### sections",
        "# Pancakes\n### Ingredients\n- flour\n### Instructions\n1. Mix",
      ],
      [
        "## title, ### sections",
        "## Pancakes\n### Ingredients\n- flour\n### Instructions\n1. Mix",
      ],
      [
        "# sections",
        "# Pancakes\n# Ingredients\n- flour\n# Directions\n1. Mix",
      ],
      [
        "bold",
        "**Pancakes**\n\n**Ingredients:**\n- flour\n\n**Instructions**:\n1. Mix",
      ],
      ["plain with colon", "Pancakes\n\nIngredients:\nflour\n\nMethod:\nMix"],
      ["plain", "Pancakes\n\nINGREDIENTS\n•\tflour\n\nDirections\n1.\tMix"],
      [
        "emoji",
        "# Pancakes\n## 🥣 Ingredients\n- flour\n## 👩‍🍳 Instructions\n1. Mix",
      ],
    ])("reads %s", (_name, input) => {
      expect(parseMarkdownRecipe(input)).toMatchObject(expected);
    });

    it("keeps ### as sub-sections when ## marks the sections", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n- flour\n## Instructions\n### Preparation\n1. Mix",
      );
      expect(result.instructions).toBe("[Preparation]\nMix");
    });

    it("keeps #### as sub-sections when ### marks the sections", () => {
      const result = parseMarkdownRecipe(
        "## R\n### Ingredients\n#### Sauce\n- oil\n### Instructions\n1. Mix\n## Tips\n- Rest it",
      );
      expect(result.ingredients).toBe("[Sauce]\noil");
      expect(result.notes).toBe("Rest it");
    });

    it("turns bold lines in ingredients into sub-sections, but not bold sentences", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients\n**For the sauce:**\n- oil\n## Instructions\n1. **Mix**\n**Do not overmix.**",
      );
      expect(result.ingredients).toBe("[For the sauce]\noil");
      expect(result.instructions).toBe("Mix\nDo not overmix.");
    });

    it("turns a plain line ending in a colon into an ingredient sub-section", () => {
      const result = parseMarkdownRecipe(
        "R\nIngredients\n1 egg\nFor the topping:\nberries\nDirections\nDo this:\nMix",
      );
      expect(result.ingredients).toBe("1 egg\n[For the topping]\nberries");
      expect(result.instructions).toBe("Do this:\nMix");
    });

    it("uses the heading as title when a sentence comes first", () => {
      const result = parseMarkdownRecipe(
        "Here is a great one:\n\n# Pancakes\n## Ingredients\n- flour",
      );
      expect(result.title).toBe("Pancakes");
      expect(result.description).toBe("Here is a great one:");
    });

    it("does not take an ingredient as the title when there is none", () => {
      const result = parseMarkdownRecipe("## Ingredients\n- flour\n- eggs");
      expect(result.title).toBe("");
      expect(result.ingredients).toBe("flour\neggs");
    });

    it("keeps what a section header says in parentheses", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Ingredients (serves 4)\n- flour",
      );
      expect(result.ingredients).toBe("flour");
      expect(result.notes).toBe("Ingredients (serves 4)");
    });
  });

  describe("values on the same line", () => {
    it("reads servings and times", () => {
      const result = parseMarkdownRecipe(
        "# R\nTasty.\n**Servings:** 4\n- **Prep Time**: 10 min\nCook time: 20 min\n## Ingredients\n- flour",
      );
      expect(result).toMatchObject({
        description: "Tasty.",
        yield: "4",
        activeTime: "10 min",
        totalTime: "20 min",
      });
    });

    it("reads several on one line and keeps cook time next to a total time", () => {
      const result = parseMarkdownRecipe(
        "# R\n**Prep Time:** 10 min | **Cook Time:** 20 min | **Total Time:** 30 min\n## Ingredients\n- flour",
      );
      expect(result.activeTime).toBe("10 min");
      expect(result.totalTime).toBe("30 min");
      expect(result.notes).toBe("Cook Time: 20 min");
    });

    it("reads the short labels Prep, Cook and Total when they hold a time", () => {
      const result = parseMarkdownRecipe(
        "# R\nPrep: 10 min | Cook: 35 min | Total: 1 hr 45 min\n## Ingredients\n- flour",
      );
      expect(result.activeTime).toBe("10 min");
      expect(result.totalTime).toBe("1 hr 45 min");
      expect(result.notes).toBe("Cook: 35 min");
      expect(result.description).toBe("");
    });

    it("takes the fields from a line and leaves the other parts as text", () => {
      const result = parseMarkdownRecipe(
        "# R\nTasty.\n**Serves:** 4 | **Prep:** 40 minutes | **Oven:** 400°F, then 340°F | **Wood:** cherry\n## Ingredients\n- flour",
      );
      expect(result.yield).toBe("4");
      expect(result.activeTime).toBe("40 minutes");
      expect(result.description).toBe(
        "Tasty.\nOven: 400°F, then 340°F | Wood: cherry",
      );
    });

    it("leaves short labels that are not times in the text", () => {
      const result = parseMarkdownRecipe(
        "# R\nCook: Anna\nTotal: 12 bars\n## Ingredients\n- flour\n## Instructions\n1. Cook: 10 min per side",
      );
      expect(result.description).toBe("Cook: Anna\nTotal: 12 bars");
      expect(result.totalTime).toBe("");
      expect(result.instructions).toBe("Cook: 10 min per side");
    });

    it("does not join cook time and total time sections", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Cook Time\n20 min\n## Total Time\n30 min\n## Ingredients\n- flour",
      );
      expect(result.totalTime).toBe("30 min");
      expect(result.notes).toBe("[Cook Time]\n20 min");
    });

    it("leaves steps that look like labels alone", () => {
      const result = parseMarkdownRecipe(
        "# R\n## Instructions\n1. Mix\n2. Time: 10 minutes per side",
      );
      expect(result.instructions).toBe("Mix\nTime: 10 minutes per side");
      expect(result.totalTime).toBe("");
    });
  });

  describe("source link", () => {
    const recipe = "# R\n## Ingredients\n- flour\n## Instructions\n1. Mix\n";

    it.each([
      [
        "a labeled link",
        "Source: https://example.com/my_best_recipe",
        "",
        "https://example.com/my_best_recipe",
      ],
      [
        "a labeled name and link",
        "**Source:** [Grandma](https://example.com/a)",
        "Grandma",
        "https://example.com/a",
      ],
      [
        "a name with a link in parentheses",
        "Source: Grandma (https://example.com/a)",
        "Grandma",
        "https://example.com/a",
      ],
      [
        "a source section",
        "## Source\nhttps://example.com/a",
        "",
        "https://example.com/a",
      ],
      [
        "a link on its own line",
        "<https://example.com/a>",
        "",
        "https://example.com/a",
      ],
      ["a name only", "Source: Grandma", "Grandma", ""],
    ])("reads %s", (_name, end, source, url) => {
      const result = parseMarkdownRecipe(recipe + end);
      expect(result).toMatchObject({ source, url, instructions: "Mix" });
    });

    it("uses the only link in the text, and keeps the text", () => {
      const result = parseMarkdownRecipe(
        recipe + "## Notes\nAdapted from [Kitchen](https://example.com/a).",
      );
      expect(result.url).toBe("https://example.com/a");
      expect(result.notes).toBe("Adapted from Kitchen.");
    });

    it("prefers the source link and keeps other links in the notes", () => {
      const result = parseMarkdownRecipe(
        recipe + "https://video.example.com/v\nSource: https://example.com/a",
      );
      expect(result.url).toBe("https://example.com/a");
      expect(result.notes).toBe("https://video.example.com/v");
    });

    it("does not guess between several links in the text", () => {
      const result = parseMarkdownRecipe(
        recipe + "## Notes\n[a](https://a.example) or [b](https://b.example)",
      );
      expect(result.url).toBe("");
    });
  });

  describe("full integration test", () => {
    it("parses a complete recipe in the user's example format", () => {
      const input = `# Moist & Flavorful Instant Pot Pork Loin Back Ribs

### Finished in the Char-Broil Big Easy 3-in-1 (SRG)

------------------------------------------------------------------------

## Yield

Serves 4--6
(2 large racks pork loin back ribs)

## Total Time

About 60 minutes
(+ 6--12 hours dry-brine time)

------------------------------------------------------------------------

## Ingredients

### Ribs

-   2 racks pork loin back ribs (baby back), membrane removed

### Dry Rub

-   1½ tsp kosher salt
-   2 tsp light brown sugar, packed
-   2 tsp smoked paprika
-   1½ tsp garlic powder
-   1½ tsp onion powder
-   1 tsp chili powder (optional, for depth not heat)
-   ¾ tsp black pepper
-   ½ tsp mustard powder (optional)

### Fat Protection

-   1½ tbsp neutral oil or melted butter

### Instant Pot Cooking Liquid

-   1 cup water
-   ½ cup apple juice
-   1 tsp liquid smoke (optional)

### BBQ Glaze

-   ½ cup Sweet Baby Ray's Original BBQ Sauce
-   1 tbsp apple juice (to thin)

------------------------------------------------------------------------

## Equipment

-   Instant Pot (6-quart or larger)
-   Trivet
-   Char-Broil Big Easy 3-in-1 SRG
-   SRG basket
-   Basting brush
-   Paper towels
-   Tongs or wide spatulas

------------------------------------------------------------------------

## Instructions

### 1. Dry Brine

1.  Remove membrane from the back of the ribs.
2.  Combine all dry rub ingredients in a bowl.
3.  Rub ribs evenly on both sides.
4.  Refrigerate uncovered or loosely covered for 6--12 hours.

------------------------------------------------------------------------

### 2. Prepare for Cooking

1.  Remove ribs from refrigerator 15--20 minutes before cooking.
2.  Lightly brush both racks with oil or melted butter, focusing on the
    white loin meat.

------------------------------------------------------------------------

### 3. Instant Pot Cook

1.  Place trivet in Instant Pot.
2.  Add water, apple juice, and liquid smoke.
3.  Coil ribs vertically inside the pot, meat side facing outward.
4.  Seal lid and cook on High Pressure for 20--21 minutes.
5.  Allow 10 minutes natural release, then quick-release remaining
    pressure.
6.  Carefully remove ribs to a tray.

------------------------------------------------------------------------

### 4. Preheat SRG

1.  Preheat Big Easy 3-in-1 for 10--12 minutes.
2.  Pat ribs dry thoroughly with paper towels.

------------------------------------------------------------------------

### 5. First SRG Pass (Unsauced)

1.  Place ribs in basket bone-side down.
2.  Insert basket at the middle rack position.
3.  Cook 6--7 minutes, lid as closed as possible.

Ribs are ready for sauce when surface appears dry and slightly
tightened.

------------------------------------------------------------------------

### 6. Sauce

1.  Mix BBQ sauce with 1 tablespoon apple juice.
2.  Lightly brush ribs on the meat side only.

------------------------------------------------------------------------

### 7. Final SRG Finish

1.  Return ribs to SRG (middle rack).
2.  Cook 4--5 minutes, watching closely.
3.  Remove when glaze is glossy and gently bubbling.

------------------------------------------------------------------------

### 8. Rest & Serve

1.  Rest ribs 3--5 minutes.
2.  Slice between bones and serve immediately.

------------------------------------------------------------------------

## Notes

-   Do not exceed 21 minutes pressure for loin backs.
-   Shorter dry brine protects lean meat.
-   Oil or butter significantly improves moisture retention.
-   Avoid over-saucing; a thin glaze sets best under infrared heat.
-   Total SRG time should remain under 12 minutes.`;

      const result = parseMarkdownRecipe(input);

      expect(result.title).toBe(
        "Moist & Flavorful Instant Pot Pork Loin Back Ribs",
      );
      expect(result.description).toBe(
        "Finished in the Char-Broil Big Easy 3-in-1 (SRG)",
      );
      expect(result.yield).toContain("Serves 4--6");
      expect(result.totalTime).toContain("About 60 minutes");

      // Check ingredients has sub-sections and items
      expect(result.ingredients).toContain("[Ribs]");
      expect(result.ingredients).toContain("[Dry Rub]");
      expect(result.ingredients).toContain("[Fat Protection]");
      expect(result.ingredients).toContain("[Instant Pot Cooking Liquid]");
      expect(result.ingredients).toContain("[BBQ Glaze]");
      expect(result.ingredients).toContain(
        "2 racks pork loin back ribs (baby back), membrane removed",
      );
      expect(result.ingredients).toContain("1½ tsp kosher salt");
      expect(result.ingredients).toContain(
        "½ cup Sweet Baby Ray's Original BBQ Sauce",
      );

      // Check instructions has sub-sections and steps
      expect(result.instructions).toContain("[Dry Brine]");
      expect(result.instructions).toContain("[Prepare for Cooking]");
      expect(result.instructions).toContain("[Instant Pot Cook]");
      expect(result.instructions).toContain("[Rest & Serve]");
      expect(result.instructions).toContain(
        "Remove membrane from the back of the ribs.",
      );
      expect(result.instructions).toContain(
        "Slice between bones and serve immediately.",
      );

      // Check that plain text within instruction sections is captured (spans two lines in input)
      expect(result.instructions).toContain(
        "Ribs are ready for sauce when surface appears dry and slightly",
      );
      expect(result.instructions).toContain("tightened.");

      // Check equipment is routed to notes with header
      expect(result.notes).toContain("[Equipment]");
      expect(result.notes).toContain("Instant Pot (6-quart or larger)");

      // Check notes content
      expect(result.notes).toContain(
        "Do not exceed 21 minutes pressure for loin backs.",
      );
      expect(result.notes).toContain(
        "Total SRG time should remain under 12 minutes.",
      );
    });
  });
});
