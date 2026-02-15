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
  // source
  source: "source",
};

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
const H1_RE = /^#\s+(.+)$/;
const H2_RE = /^##\s+(.+)$/;
const H3_RE = /^###\s+(.+)$/;
const LIST_MARKER_RE = /^(?:[-*+]|\d+[.)]) +/;
const CHECKBOX_RE = /^- \[[ x]\] +/i;

function stripMarkdownFormatting(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/_([^\s_](?:.*?[^\s_])?)_/g, "$1")
    .replace(/`(.+?)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
}

function normalizeSectionHeader(raw: string): {
  field: RecipeField;
  notesHeader: string | null;
} | null {
  const cleaned = raw.replace(/:$/, "").trim().toLowerCase();

  // Check if it maps to notes with a bracket header
  const notesHeader = NOTES_WITH_HEADER_SECTIONS[cleaned];
  if (notesHeader) {
    return { field: "notes", notesHeader };
  }

  const field = SECTION_FIELD_MAP[cleaned];
  if (field) {
    return { field, notesHeader: null };
  }

  // Unrecognized section → route to notes with a bracket header
  return { field: "notes", notesHeader: raw.replace(/:$/, "").trim() };
}

function stripListMarker(line: string): string {
  return line.replace(CHECKBOX_RE, "").replace(LIST_MARKER_RE, "");
}

function stripSubsectionNumberPrefix(text: string): string {
  return text.replace(/^\d+[.)]\s*/, "");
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
  const normalized = markdown.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  // Replace backslash + newline with a space (line continuation)
  const text = normalized.replace(/\\\n/g, " ");

  const lines = text.split("\n");

  let currentField: RecipeField | null = null;
  let titleFound = false;
  let firstSectionFound = false;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Skip horizontal rules
    if (HORIZONTAL_RULE_RE.test(trimmed)) {
      continue;
    }

    // Skip empty lines
    if (!trimmed) {
      continue;
    }

    // Check for H1 (title)
    const h1Match = trimmed.match(H1_RE);
    if (h1Match && !titleFound) {
      result.title = stripMarkdownFormatting(h1Match[1].trim());
      titleFound = true;
      currentField = "description";
      continue;
    }

    // Check for H2 (section header)
    const h2Match = trimmed.match(H2_RE);
    if (h2Match) {
      firstSectionFound = true;
      const sectionInfo = normalizeSectionHeader(h2Match[1]);
      if (sectionInfo) {
        currentField = sectionInfo.field;
        if (sectionInfo.notesHeader) {
          appendLine(result, "notes", `[${sectionInfo.notesHeader}]`);
        }
      }
      continue;
    }

    // Check for H3 (sub-section header)
    const h3Match = trimmed.match(H3_RE);
    if (h3Match) {
      // If we haven't found a title yet, treat this as a subtitle/description
      if (!firstSectionFound && titleFound) {
        appendLine(
          result,
          "description",
          stripMarkdownFormatting(h3Match[1].trim()),
        );
        continue;
      }

      // Within a list field, convert to bracket notation
      if (currentField && LIST_FIELDS.has(currentField)) {
        const headerText = stripSubsectionNumberPrefix(
          stripMarkdownFormatting(h3Match[1].trim()),
        );
        appendLine(result, currentField, `[${headerText}]`);
      }
      continue;
    }

    // If no title found yet, use the first non-empty line
    if (!titleFound) {
      result.title = stripMarkdownFormatting(trimmed);
      titleFound = true;
      currentField = "description";
      continue;
    }

    // If we're not in any section yet, accumulate into description
    if (!firstSectionFound) {
      appendLine(result, "description", stripMarkdownFormatting(trimmed));
      continue;
    }

    // We have a content line within a section
    if (!currentField) continue;

    const strippedLine = stripMarkdownFormatting(
      stripListMarker(trimmed),
    ).trim();

    if (!strippedLine) continue;

    if (LIST_FIELDS.has(currentField)) {
      appendLine(result, currentField, strippedLine);
    } else {
      // For scalar fields, append with space or newline
      if (result[currentField]) {
        result[currentField] += "\n" + strippedLine;
      } else {
        result[currentField] = strippedLine;
      }
    }
  }

  // Trim all fields
  for (const key of Object.keys(result) as RecipeField[]) {
    result[key] = result[key].trim();
  }

  return result;
}
