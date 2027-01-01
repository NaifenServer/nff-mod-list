import { resolveCommandCategoryAlias, resolveQueryField, resolveSortField } from "../aliases.js";
import type { QueryToken } from "../types.js";

export function unescapeDoubleQuoted(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] === "\\" && i + 1 < raw.length) {
      i += 1;
      out += raw[i];
      continue;
    }
    out += raw[i];
  }
  return out;
}

function readDoubleQuotedSpan(
  input: string,
  start: number,
  limit = input.length,
): { end: number; value: string; closed: boolean } {
  let i = start + 1;
  while (i < limit) {
    const ch = input[i];
    if (ch === "\\" && i + 1 < limit) {
      i += 2;
      continue;
    }
    if (ch === '"') {
      return { end: i + 1, value: unescapeDoubleQuoted(input.slice(start + 1, i)), closed: true };
    }
    i += 1;
  }
  return { end: limit, value: unescapeDoubleQuoted(input.slice(start + 1, limit)), closed: false };
}

function readSingleQuoted(input: string, start: number, limit: number): number {
  let i = start + 1;
  while (i < limit) {
    if (input[i] === "\\" && i + 1 < limit) {
      i += 2;
      continue;
    }
    if (input[i] === "'") {
      return i + 1;
    }
    i += 1;
  }
  return limit;
}

export function lexQuerySegment(input: string, offset = 0, limit = input.length): QueryToken[] {
  const tokens: QueryToken[] = [];
  let i = offset;

  while (i < limit) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "lparen", start: i, end: i + 1, raw: "(" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen", start: i, end: i + 1, raw: ")" });
      i += 1;
      continue;
    }

    if (ch === "&" && input[i + 1] === "&") {
      tokens.push({ type: "dropped-binary", start: i, end: i + 2, raw: "&&" });
      i += 2;
      continue;
    }
    if (ch === "|" && input[i + 1] === "|") {
      tokens.push({ type: "dropped-binary", start: i, end: i + 2, raw: "||" });
      i += 2;
      continue;
    }

    if (ch === "-" || ch === "!") {
      const start = i;
      const op = ch;
      tokens.push({ type: "dropped-negation", start, end: start + 1, raw: op });
      i += 1;
      continue;
    }

    if (ch === "'") {
      const end = readSingleQuoted(input, i, limit);
      tokens.push({ type: "single-quote", start: i, end, raw: input.slice(i, end) });
      i = end;
      continue;
    }

    if (ch === '"') {
      const quoted = readDoubleQuotedSpan(input, i, limit);
      tokens.push({
        type: "dangling-quote",
        start: i,
        end: quoted.end,
        raw: input.slice(i, quoted.end),
        value: quoted.value,
        closed: quoted.closed,
      });
      i = quoted.end;
      continue;
    }

    const start = i;
    while (i < limit && !/[\s():："'&|]/.test(input[i])) {
      i += 1;
    }

    // Handle lone `&` or `|` as a word character so loops always advance.
    if (i === start && (input[i] === "&" || input[i] === "|")) {
      i += 1;
    }

    // Key:value / Key：value token (treat NOT:/AND:/OR: as operator + colon-trigger, not unknownFacet).
    if (i > start && i < limit && (input[i] === ":" || input[i] === "：")) {
      const rawKey = input.slice(start, i);
      const upperKey = rawKey.toUpperCase();
      if (upperKey === "AND" || upperKey === "OR" || upperKey === "NOT") {
        tokens.push({
          type: upperKey === "AND" ? "and" : upperKey === "OR" ? "or" : "not",
          start,
          end: i,
          raw: rawKey,
        });
        continue;
      }
      let cursor = i + 1;
      while (cursor < limit && /\s/.test(input[cursor])) {
        cursor += 1;
      }

      const valueStart = cursor;
      let value = "";
      let valueEnd = cursor;
      let quoted = false;
      let quoteClosed = true;
      let wildcard = false;
      let singleQuoted = false;
      let hasValue = false;

      if (cursor < limit && input[cursor] === '"') {
        const res = readDoubleQuotedSpan(input, cursor, limit);
        value = res.value;
        valueEnd = res.end;
        quoted = true;
        quoteClosed = res.closed;
        hasValue = true;
        cursor = res.end;
      } else if (cursor < limit && input[cursor] === "'") {
        const end = readSingleQuoted(input, cursor, limit);
        value = input.slice(cursor, end);
        valueEnd = end;
        singleQuoted = true;
        hasValue = true;
        cursor = end;
      } else if (cursor < limit && !/[\s():：]/.test(input[cursor])) {
        while (cursor < limit && !/[\s():："'&|]/.test(input[cursor])) {
          cursor += 1;
        }
        if (cursor === valueStart && (input[cursor] === "&" || input[cursor] === "|")) {
          if (input[cursor + 1] === input[cursor]) {
            // Leave `&&`/`||` for the next iteration.
          } else {
            cursor += 1;
          }
        }
        value = input.slice(valueStart, cursor);
        valueEnd = cursor;
        hasValue = value.length > 0;
        wildcard = value === "*";
      }

      tokens.push({
        type: "facet",
        start,
        end: hasValue ? valueEnd : i + 1,
        rawKey,
        field: resolveQueryField(rawKey),
        sortField: resolveSortField(rawKey),
        categoryAlias: resolveCommandCategoryAlias(rawKey),
        value,
        valueStart: hasValue ? valueStart : i + 1,
        valueEnd: hasValue ? valueEnd : i + 1,
        quoted,
        quoteClosed,
        wildcard,
        singleQuoted,
        hasValue,
      });
      i = hasValue ? valueEnd : i + 1;
      continue;
    }

    // Leading colon (`:term`) kept as a word so root/colon triggers do not trigger unknownFacet.
    if (i === start && (input[i] === ":" || input[i] === "：")) {
      let cursor = i + 1;
      while (cursor < limit && !/[\s():："'&|]/.test(input[cursor])) {
        cursor += 1;
      }
      tokens.push({ type: "word", start, end: cursor, raw: input.slice(start, cursor) });
      i = cursor;
      continue;
    }

    const raw = input.slice(start, i);
    const upper = raw.toUpperCase();
    if (upper === "AND") {
      tokens.push({ type: "and", start, end: i, raw });
    } else if (upper === "OR") {
      tokens.push({ type: "or", start, end: i, raw });
    } else if (upper === "NOT") {
      tokens.push({ type: "not", start, end: i, raw });
    } else {
      tokens.push({ type: "word", start, end: i, raw });
    }
  }

  return tokens;
}
