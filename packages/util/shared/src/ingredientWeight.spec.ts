import { describe, expect, it } from "vitest";
import { getAnchorUnitOptions } from "./ingredientWeight";
import {
  getTargetSystem,
  parseIngredients,
  parseInstructions,
  type UnitSystem,
} from "./parsers";

const show = (line: string, scale: string, unitSystem?: UnitSystem) =>
  parseIngredients(line, scale, {
    decimalNotationMode: ".",
    targetSystem: getTargetSystem(unitSystem),
  })[0].plaintextContent;

const grams = (line: string) =>
  getAnchorUnitOptions(line, ".").find((option) => option.unit === "g");

describe("getAnchorUnitOptions", () => {
  it.each([
    ["1 1/4 pounds sirloin steak (I like top sirloin)", 567, "lb"],
    ["4 lb. chicken wings", 1814, "lb"],
    ["1 lb 6 oz raw in-shell peanuts (dried, not roasted)", 624, "lb"],
    ["450 g (1 lb) sweet potato, one kind or a mix", 450, "g"],
    [
      "200g / 7 oz  dried wide rice noodles (, or 15 oz / 450g fresh)",
      200,
      "g",
    ],
    ["1 cup / 150g / 5oz   chicken thighs", 150, "g"],
    ["1 14 pound (after trim) whole packer brisket", 6350, "lb"],
    ["1 2.5 lb chicken", 1134, "lb"],
    ["1 turkey (10 to 12 pounds)", 4536, "lb"],
    ["10 bone-in, skin-on chicken thighs (about 6 pounds)", 2722, "lb"],
    ["1 (5 oz) can tuna (drained)", 142, "oz"],
    ["2 (14 oz) cans tomatoes", 794, "oz"],
    ["2 cans (14 oz) tomatoes", 794, "oz"],
    ["4 chicken breasts (6 oz each)", 680, "oz"],
    ["1 lb + 8 oz ground beef", 680, "lb"],
  ])("reads the weight the recipe gives in %s", (line, expected, unit) => {
    const options = getAnchorUnitOptions(line, ".");
    expect(Math.round(grams(line)?.qtyValue ?? 0)).toBe(expected);
    expect(options[0]).toMatchObject({
      unit,
      isWeight: true,
      isEstimate: false,
    });
  });

  it.each([
    ["2 cups almond flour (or finely ground almonds)", 192],
    ["2 cups flour", 240],
    ["1/2 c. (1 stick) unsalted butter", 113],
    ["6 cups cold water", 1420],
  ])("estimates a weight for %s, own unit first", (line, expected) => {
    const options = getAnchorUnitOptions(line, ".");
    expect(options[0].isWeight).toBe(false);
    expect(grams(line)?.isEstimate).toBe(true);
    expect(Math.abs((grams(line)?.qtyValue ?? 0) - expected)).toBeLessThan(3);
  });

  it.each([
    "2 eggs",
    "1 1/4 cups red beans (soak overnight)",
    "2 tsp rub per 1 lb of meat",
    "4 cloves garlic, smashed",
  ])("offers only the line's own unit for %s", (line) => {
    const options = getAnchorUnitOptions(line, ".");
    expect(options).toHaveLength(1);
    expect(options[0].isWeight).toBe(false);
  });

  it("offers nothing for headers and lines without an amount", () => {
    expect(getAnchorUnitOptions("[For 2 lb of ribs]", ".")).toEqual([]);
    expect(getAnchorUnitOptions("salt and pepper to taste", ".")).toEqual([]);
  });

  it("reads decimal commas", () => {
    const options = getAnchorUnitOptions("1,5 kg Kartoffeln", ",");
    expect(options[0]).toMatchObject({ unit: "kg", qtyText: "1,5" });
  });
});

describe("scaling an amount written two ways", () => {
  it.each([
    ["1 lb 6 oz raw peanuts", "2", "2 3/4 lb raw peanuts"],
    ["450 g (1 lb) sweet potato", "2", "900 g (2 lb) sweet potato"],
    ["1 cup / 150g / 5oz   chicken", "2", "2 cup / 300g / 10oz   chicken"],
    ["300 ml (1 1/4 cups) water", "2", "600 ml (2 1/2 cups) water"],
    ["30 g (about 3 tablespoons) sago", "2", "60 g (about 6 tablespoons) sago"],
    ["2 pounds chicken ((900g))", "2", "4 pounds chicken ((1800g))"],
  ])("scales both in %s", (line, scale, expected) => {
    expect(show(line, scale)).toBe(expected);
  });

  it.each([
    [
      "10 tsp salt (1 tsp for each cup)",
      "2",
      "20 tsp salt (1 tsp for each cup)",
    ],
    ["2 (14 oz) cans tomatoes", "2", "4 (14 oz) cans tomatoes"],
    ["1/2 c. (1 stick) butter", "2", "1 c. (1 stick) butter"],
    [
      "1/3 cup salt (if table salt: 3 tbsp)",
      "3",
      "1 cup salt (if table salt: 3 tbsp)",
    ],
  ])("leaves a different amount alone in %s", (line, scale, expected) => {
    expect(show(line, scale)).toBe(expected);
  });

  it("leaves the author's text alone at the original size", () => {
    for (const line of ["1 lb 6 oz raw peanuts", "450 g (1 lb) sweet potato"]) {
      expect(show(line, "1")).toBe(line);
    }
    expect(show("[For 1 lb 6 oz]", "2")).toBe("For 1 lb 6 oz");
  });
});

describe("both unit systems", () => {
  it.each([
    ["1 1/4 pounds sirloin", "1", "1 1/4 pounds (566.99 g) sirloin"],
    ["2 cups milk", "2", "4 cups (~946.35 ml) milk"],
    ["500 g flour", "2", "1000 g (~2.2 lb) flour"],
    ["236ml milk", "1", "236 ml (~1 c) milk"],
    ["10 to 12 oz pasta", "1", "10 to 12 oz (~283.5 g to ~340.19 g) pasta"],
    ["1 lb 6 oz peanuts", "1", "1 3/8 lb (~623.69 g) peanuts"],
    ["2 eggs", "1", "2 eggs"],
  ])("adds the other system to %s", (line, scale, expected) => {
    expect(show(line, scale, "both")).toBe(expected);
  });

  it.each([
    ["450 g (1 lb) sweet potato", "2", "900 g (2 lb) sweet potato"],
    ["1 cup or 250ml milk", "1", "1 cup or 250ml milk"],
  ])("does not repeat what %s already gives", (line, scale, expected) => {
    expect(show(line, scale, "both")).toBe(expected);
  });

  it("covers amounts in braces in the instructions", () => {
    const [step] = parseInstructions("Add {2 cups} of stock", "1", {
      decimalNotationMode: ".",
      targetSystem: getTargetSystem("both"),
    });
    expect(step.plaintextContent).toBe("Add 2 cups (~473.18 ml) of stock");
  });
});
