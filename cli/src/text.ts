import { createHash } from "node:crypto";
import type { Sha256Hex } from "./types.ts";

const BINARY_SAMPLE_BYTES = 8192;
const BINARY_CONTROL_SHARE = 0.3;
// Without ignoreBOM, TextDecoder consumes a leading U+FEFF: that is the whole BOM fix.
const STRICT_UTF8 = new TextDecoder("utf-8", { fatal: true });
const ALNUM = /[\p{L}\p{N}]/u;
const WHITESPACE = /\s/u;

export interface ByteInspection {
  readonly looksBinary: boolean;
  /** Valid UTF-8 decoded, leading BOM removed, CRLF and lone CR turned into LF. Null if not valid UTF-8. */
  readonly text: string | null;
}

/** Measured once per file that reaches the text stage, so no text rule rescans content. */
export interface TextFacts {
  readonly content: string;
  readonly utf8Bytes: number;
  /** A trailing newline does not open a new line, and "" has 0 lines. */
  readonly lines: number;
  /** In code points, excluding the newline. */
  readonly maxLineLength: number;
  readonly avgLineLength: number;
  /** Share of all code points that are letters or digits. */
  readonly alnumShare: number;
  readonly nonWhitespaceChars: number;
  /** Lines with at least one non-whitespace character. */
  readonly nonBlankLines: number;
  /** Longest run of base64-alphabet characters (A-Z a-z 0-9 + /), the shape of an inlined blob. */
  readonly longestEncodedRun: number;
  /**
   * Share of non-blank lines that repeat an earlier line of the same file, compared after
   * trimming. Lines shorter than REPEAT_MIN_LENGTH never count as repeats, so `}` and `end` do not.
   */
  readonly repeatedLineShare: number;
  /** Share of non-blank lines made only of number and string literals and punctuation. */
  readonly literalLineShare: number;
}

/** Shorter trimmed lines, such as `}`, `end` or `break;`, repeat in any program. */
export const REPEAT_MIN_LENGTH = 8;

/**
 * Counts only C0 control bytes as binary evidence. The old filter also counted bytes
 * above 126, which marks UTF-8 CJK or accented text as binary.
 */
export function inspectBytes(bytes: Uint8Array): ByteInspection {
  const sampleLength = Math.min(bytes.length, BINARY_SAMPLE_BYTES);
  let controls = 0;
  for (let i = 0; i < sampleLength; i++) {
    const byte = bytes[i]!;
    if (byte === 0) return { looksBinary: true, text: null };
    if (byte < 0x20 && (byte < 0x09 || byte > 0x0d) && byte !== 0x1b) controls++;
  }
  if (controls > sampleLength * BINARY_CONTROL_SHARE) return { looksBinary: true, text: null };
  const text = decodeStrict(bytes);
  return { looksBinary: false, text: text === null ? null : text.replace(/\r\n?/g, "\n") };
}

function decodeStrict(bytes: Uint8Array): string | null {
  try {
    return STRICT_UTF8.decode(bytes);
  } catch {
    return null;
  }
}

export function measureText(content: string): TextFacts {
  let codePoints = 0;
  let newlines = 0;
  let alnum = 0;
  let nonWhitespace = 0;
  let lineLength = 0;
  let maxLineLength = 0;
  let encodedRun = 0;
  let longestEncodedRun = 0;
  for (const char of content) {
    codePoints++;
    const code = char.charCodeAt(0);
    if (isBase64Char(code)) {
      encodedRun++;
      if (encodedRun > longestEncodedRun) longestEncodedRun = encodedRun;
    } else {
      encodedRun = 0;
    }
    if (char === "\n") {
      newlines++;
      if (lineLength > maxLineLength) maxLineLength = lineLength;
      lineLength = 0;
      continue;
    }
    lineLength++;
    if (code < 0x80) {
      const lower = code | 0x20;
      if ((code >= 0x30 && code <= 0x39) || (lower >= 0x61 && lower <= 0x7a)) alnum++;
      if (code !== 0x20 && (code < 0x09 || code > 0x0d)) nonWhitespace++;
    } else {
      if (ALNUM.test(char)) alnum++;
      if (!WHITESPACE.test(char)) nonWhitespace++;
    }
  }
  if (lineLength > maxLineLength) maxLineLength = lineLength;
  const lines = newlines + (lineLength > 0 ? 1 : 0);
  const shape = measureLines(content);
  return {
    content,
    utf8Bytes: Buffer.byteLength(content, "utf8"),
    lines,
    maxLineLength,
    avgLineLength: lines === 0 ? 0 : (codePoints - newlines) / lines,
    alnumShare: codePoints === 0 ? 0 : alnum / codePoints,
    nonWhitespaceChars: nonWhitespace,
    longestEncodedRun,
    ...shape,
  };
}

function isBase64Char(code: number): boolean {
  const lower = code | 0x20;
  return (lower >= 0x61 && lower <= 0x7a) || (code >= 0x30 && code <= 0x39) || code === 0x2b || code === 0x2f;
}

function measureLines(content: string): Pick<TextFacts, "nonBlankLines" | "repeatedLineShare" | "literalLineShare"> {
  const seen = new Set<string>();
  let nonBlank = 0;
  let repeated = 0;
  let literal = 0;
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "") continue;
    nonBlank++;
    if (isLiteralLine(trimmed)) literal++;
    if (trimmed.length < REPEAT_MIN_LENGTH) continue;
    if (seen.has(trimmed)) repeated++;
    else seen.add(trimmed);
  }
  return {
    nonBlankLines: nonBlank,
    repeatedLineShare: nonBlank === 0 ? 0 : repeated / nonBlank,
    literalLineShare: nonBlank === 0 ? 0 : literal / nonBlank,
  };
}

const LITERAL_PUNCTUATION = new Set([" ", "\t", ",", ";", ":", "(", ")", "[", "]", "{", "}"]);

/**
 * True for a line such as `0x1f, 0x8b, 0x08,` or `"alpha", "beta",`: only numbers, quoted
 * strings and list punctuation, with at least one number or string. A hand-written scanner,
 * not a regex, so a long line costs one linear pass and never backtracks.
 */
export function isLiteralLine(line: string): boolean {
  let literals = 0;
  let i = 0;
  while (i < line.length) {
    const char = line[i]!;
    if (LITERAL_PUNCTUATION.has(char)) {
      i++;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      const end = closingQuote(line, i);
      if (end < 0) return false;
      i = end + 1;
      literals++;
      continue;
    }
    const end = numberEnd(line, i);
    if (end === i) return false;
    i = end;
    literals++;
  }
  return literals > 0;
}

function closingQuote(line: string, open: number): number {
  const quote = line[open];
  for (let i = open + 1; i < line.length; i++) {
    if (line[i] === "\\") i++;
    else if (line[i] === quote) return i;
  }
  return -1;
}

/**
 * End of a numeric literal starting at `start`, or `start` when there is none: an optional
 * sign, then a digit, then digits, letters, `_` and `.` (hex, exponents, `1.5f`, `10n`, `0u8`).
 */
function numberEnd(line: string, start: number): number {
  let i = start;
  if (line[i] === "-" || line[i] === "+") i++;
  if (i >= line.length || line[i]! < "0" || line[i]! > "9") return start;
  const hex = line[i] === "0" && (line[i + 1] === "x" || line[i + 1] === "X");
  while (i < line.length) {
    const char = line[i]!;
    const word = (char >= "0" && char <= "9") || (char >= "a" && char <= "z") || (char >= "A" && char <= "Z") || char === "_" || char === ".";
    const exponentSign = !hex && (char === "-" || char === "+") && (line[i - 1] === "e" || line[i - 1] === "E");
    if (!word && !exponentSign) break;
    i++;
  }
  return i;
}

export function sha256Utf8(content: string): Sha256Hex {
  return createHash("sha256").update(content, "utf8").digest("hex") as Sha256Hex;
}
