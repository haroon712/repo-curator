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
}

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
  for (const char of content) {
    codePoints++;
    if (char === "\n") {
      newlines++;
      if (lineLength > maxLineLength) maxLineLength = lineLength;
      lineLength = 0;
      continue;
    }
    lineLength++;
    const code = char.charCodeAt(0);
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
  return {
    content,
    utf8Bytes: Buffer.byteLength(content, "utf8"),
    lines,
    maxLineLength,
    avgLineLength: lines === 0 ? 0 : (codePoints - newlines) / lines,
    alnumShare: codePoints === 0 ? 0 : alnum / codePoints,
    nonWhitespaceChars: nonWhitespace,
  };
}

export function sha256Utf8(content: string): Sha256Hex {
  return createHash("sha256").update(content, "utf8").digest("hex") as Sha256Hex;
}
