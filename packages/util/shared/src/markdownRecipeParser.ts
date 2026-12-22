export interface ParsedMarkdownRecipe {
  title: string;
  description: string;
  yield: string;
  activeTime: string;
  totalTime: string;
  source: string;
  url: string;
  notes: string;
  ingredients: string;
  instructions: string;
}

type RecipeField = keyof ParsedMarkdownRecipe;

const SECTION_FIELD_MAP: Record<string, RecipeField> = {
  // yield
  yield: "yield",
  servings: "yield",
  serves: "yield",
  portions: "yield",
  makes: "yield",
  yields: "yield",
  // totalTime
  "total time": "totalTime",
  "cook time": "totalTime",
  "cooking time": "totalTime",
  time: "totalTime",
  // activeTime
  "active time": "activeTime",
  "prep time": "activeTime",
  "preparation time": "activeTime",
  "hands-on time": "activeTime",
  // ingredients
  ingredients: "ingredients",
  // instructions
  instructions: "instructions",
  directions: "instructions",
  steps: "instructions",
  method: "instructions",
  preparation: "instructions",
  procedure: "instructions",
  // notes
  notes: "notes",
  tips: "notes",
  tip: "notes",
  "chef's notes": "notes",
  "cook's notes": "notes",
  variations: "notes",
  // description
  description: "description",
  about: "description",
  intro: "description",
  introduction: "description",
  // source (a link in it goes to url)
  source: "source",
  url: "source",
  link: "source",
  "original recipe": "source",
};

/** When there is also a "Total Time", these go to the notes instead of joining it. */
const PARTIAL_TIMES = new Set(["cook time", "cooking time", "time"]);

/**
 * Section headers that map to notes but should include a bracket-notation
 * header to preserve context (e.g., ## Equipment → [Equipment] in notes).
 */
const NOTES_WITH_HEADER_SECTIONS: Record<string, string> = {
  equipment: "Equipment",
  tools: "Tools",
};

const LIST_FIELDS = new Set<RecipeField>([
  "ingredients",
  "instructions",
  "notes",
]);

const HORIZONTAL_RULE_RE = /^(-{3,}|\*{3,}|_{3,})$/;
const HEADING_RE = /^(#{1,6})\s+(.+)$/;
const LIST_MARKER_RE = /^(?:[-*+•]|\d+[.)])\s+/;
const CHECKBOX_RE = /^- \[[ x]\] +/i;
/** "**For the sauce:**" alone on a line, but not a bold sentence. */
const BOLD_LINE_RE = /^(\*\*|__)([^*_]*[^*_.!?])\1:?$/;
/** "Servings: 4", "**Prep Time:** 10 min" */
const LABELED_VALUE_RE = /^[*_]*([\p{L}' -]+?)[*_]*\s*:\s*[*_]*\s*(.+)$/u;
const LINK_RE = /https?:\/\/[^\s<>()[\]]+/g;
const ONLY_LINK_RE = /^<?(https?:\/\/[^\s<>()[\]]+)>?$/;
const TOTAL_TIME_RE = /\btotal(?: time)?[*_]*\s*(?::|$)/im;
/** "Prep: 10 min" means prep time, but "Cook: Anna" and "Total: 12 bars" do not */
const SHORT_TIME_NAMES = new Set(["prep", "cook", "total", "active"]);
const DURATION_RE = /\d\s*(?:h|hrs?|hours?|m|mins?|minutes?)\b/i;
/** "## Ingredients (serves 4)" */
const TRAILING_PARENS_RE = /\([^()]*\)[^\p{L}\p{N}]*$/u;

function stripMarkdownFormatting(text: string): string {
  return (
    text
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/__(.+?)__/g, "$1")
      // Not "5*3 cm*2" or "1 * 2 cups": a lone asterisk beside a letter, a digit or a space is not emphasis
      .replace(/(^|[^\w*])\*([^\s*](?:.*?[^\s*])?)\*(?![\w*])/g, "$1$2")
      .replace(/_([^\s_](?:.*?[^\s_])?)_/g, "$1")
      .replace(/`(.+?)`/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
  );
}

function stripListMarker(line: string): string {
  return line.replace(CHECKBOX_RE, "").replace(LIST_MARKER_RE, "");
}

function stripSubsectionNumberPrefix(text: string): string {
  return text.replace(/^\d+[.)]\s*/, "");
}

/** "🥣 **Ingredients (serves 4):**" → "ingredients" */
function normalizeName(text: string): string {
  return text
    .replace(TRAILING_PARENS_RE, "")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .replace(/’/g, "'")
    .toLowerCase();
}

function findLinks(text: string): string[] {
  return (text.match(LINK_RE) || []).map((link) =>
    link.replace(/[.,;:!]+$/, ""),
  );
}

function appendLine(
  result: ParsedMarkdownRecipe,
  field: RecipeField,
  text: string,
) {
  if (result[field]) {
    result[field] += "\n" + text;
  } else {
    result[field] = text;
  }
}

export function parseMarkdownRecipe(markdown: string): ParsedMarkdownRecipe {
  const result: ParsedMarkdownRecipe = {
    title: "",
    description: "",
    yield: "",
    activeTime: "",
    totalTime: "",
    source: "",
    url: "",
    notes: "",
    ingredients: "",
    instructions: "",
  };

  if (!markdown || !markdown.trim()) {
    return result;
  }

  // Normalize line endings and handle backslash continuations
  const text = markdown
    .replace(/\r\n?/g, "\n")
    // Replace backslash + newline with a space (line continuation)
    .replace(/\\\n/g, " ");

  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !HORIZONTAL_RULE_RE.test(line));

  const hasTotalTime = TOTAL_TIME_RE.test(text);
  const isExtraTime = (name: string) => hasTotalTime && PARTIAL_TIMES.has(name);
  const getField = (name: string): RecipeField | undefined => {
    if (isExtraTime(name)) return "notes";
    if (Object.hasOwn(NOTES_WITH_HEADER_SECTIONS, name)) return "notes";
    return Object.hasOwn(SECTION_FIELD_MAP, name)
      ? SECTION_FIELD_MAP[name]
      : undefined;
  };

  const headings = lines.flatMap((line) => {
    const match = line.match(HEADING_RE);
    return match
      ? [{ level: match[1].length, field: getField(normalizeName(match[2])) }]
      : [];
  });
  // The heading level this text uses for its sections: deeper ones are sub-sections
  const main = headings.filter(
    ({ field }) => field === "ingredients" || field === "instructions",
  );
  const known = main.length ? main : headings.filter(({ field }) => field);
  const sectionLevel = known.length
    ? Math.min(...known.map((h) => h.level))
    : 2;

  /** The field a line starts, if it is a recognized section header */
  const getSectionField = (line: string): RecipeField | undefined => {
    if (LIST_MARKER_RE.test(line)) return undefined;
    const heading = line.match(HEADING_RE);
    if (heading && heading[1].length > sectionLevel) return undefined;
    return getField(normalizeName(heading ? heading[2] : line));
  };

  /** "Prep: 10 min | Servings: 4 | Oven: 400°F" as field/value pairs; parts that are not a field ("Oven") are the rest */
  const getLabeledValues = (line: string) => {
    const parts = stripListMarker(line)
      .split(/\s*[|•·]\s*/)
      .filter(Boolean);
    const found = parts.map((part) => {
      const match = part.match(LABELED_VALUE_RE);
      let name = match ? normalizeName(match[1]) : "";
      if (match && SHORT_TIME_NAMES.has(name) && DURATION_RE.test(match[2])) {
        name += " time";
      }
      const field = getField(name);
      if (!match || !field) return null;
      if (isExtraTime(name)) return { field, value: part };
      return LIST_FIELDS.has(field) || field === "description"
        ? null
        : { field, value: match[2].replace(/[*_]+$/, "") };
    });
    return {
      pairs: found.filter((pair) => pair !== null),
      rest: parts.filter((_, i) => found[i] === null).join(" | "),
    };
  };

  const firstSection = lines.findIndex((line) => getSectionField(line));
  const intro = firstSection === -1 ? lines : lines.slice(0, firstSection);
  let titleIndex = intro.findIndex((line) => {
    const level = line.match(HEADING_RE)?.[1].length;
    return level && (level === 1 || level < sectionLevel);
  });
  if (titleIndex === -1) {
    titleIndex = intro.findIndex(
      (line) =>
        !ONLY_LINK_RE.test(line) && !getLabeledValues(line).pairs.length,
    );
  }

  let currentField: RecipeField = "description";
  let inSection = false;
  let sourceLink = "";
  const loneLinks: string[] = [];

  const addSource = (value: string) => {
    sourceLink ||= findLinks(value)[0] || "";
    const name = stripMarkdownFormatting(
      value
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(LINK_RE, "")
        .replace(/\(\s*\)|<\s*>/g, ""),
    ).replace(/[\s,:–-]+$/, "");
    if (name) appendLine(result, "source", name);
  };

  lines.forEach((line, i) => {
    const heading = line.match(HEADING_RE);
    const headingText = heading && stripMarkdownFormatting(heading[2].trim());

    if (i === titleIndex) {
      result.title = headingText ?? stripMarkdownFormatting(line);
      return;
    }

    const sectionField = getSectionField(line);
    if (sectionField) {
      currentField = sectionField;
      inSection = true;
      const label = headingText ?? stripMarkdownFormatting(line);
      const name = normalizeName(label);
      const notesHeader = isExtraTime(name)
        ? label.replace(/:$/, "")
        : NOTES_WITH_HEADER_SECTIONS[name];
      if (notesHeader) appendLine(result, "notes", `[${notesHeader}]`);
      // Keep what the parentheses said, such as "Ingredients (serves 4)"
      else if (TRAILING_PARENS_RE.test(label))
        appendLine(result, "notes", label);
      return;
    }

    if (heading && headingText) {
      const level = heading[1].length;
      if (!inSection && level > 2) {
        // A subtitle under the title
        appendLine(result, "description", headingText);
      } else if (level > sectionLevel && LIST_FIELDS.has(currentField)) {
        const subsection = stripSubsectionNumberPrefix(headingText);
        appendLine(result, currentField, `[${subsection}]`);
      } else if (level <= sectionLevel) {
        // Unrecognized section → route to notes with a bracket header
        currentField = "notes";
        inSection = true;
        appendLine(
          result,
          "notes",
          `[${headingText.replace(/:$/, "").trim()}]`,
        );
      } else {
        appendLine(result, "notes", headingText);
      }
      return;
    }

    if (currentField === "source") {
      addSource(stripListMarker(line));
      return;
    }

    const loneLink = stripListMarker(line).match(ONLY_LINK_RE);
    if (loneLink) {
      loneLinks.push(loneLink[1]);
      return;
    }

    const inSteps =
      currentField === "ingredients" || currentField === "instructions";
    const { pairs: labeled, rest } = getLabeledValues(line);
    if (
      labeled.length &&
      labeled.every(
        ({ field }) =>
          field === "source" ||
          (!inSteps && (field === "notes" || !result[field])),
      )
    ) {
      for (const { field, value } of labeled) {
        if (field === "source") addSource(value);
        else appendLine(result, field, stripMarkdownFormatting(value).trim());
      }
      if (rest) {
        appendLine(result, currentField, stripMarkdownFormatting(rest).trim());
      }
      return;
    }

    // "**For the sauce**", or a plain "For the sauce:" between ingredients
    const isSubsection =
      BOLD_LINE_RE.test(line) ||
      (currentField === "ingredients" &&
        line.endsWith(":") &&
        !LIST_MARKER_RE.test(line));
    if (inSteps && isSubsection) {
      const subsection = stripMarkdownFormatting(line).replace(/:+$/, "");
      appendLine(result, currentField, `[${subsection.trim()}]`);
      return;
    }

    const content = stripMarkdownFormatting(
      inSection ? stripListMarker(line) : line,
    ).trim();
    if (content) appendLine(result, currentField, content);
  });

  // The labeled source link wins, then a link on its own line, then the only link there is
  const allLinks = new Set(findLinks(text));
  result.url =
    sourceLink || loneLinks[0] || (allLinks.size === 1 ? [...allLinks][0] : "");
  for (const link of new Set(loneLinks)) {
    if (link !== result.url) appendLine(result, "notes", link);
  }

  for (const key of Object.keys(result) as RecipeField[]) {
    result[key] = result[key].trim();
  }

  return result;
}
