"use strict";

function parseQuickEdit(command) {
  if (typeof command !== "string" || command.length > 500 || /[\u0000-\u001f\u007f]/u.test(command)) {
    return { error: "syntax" };
  }
  const input = command.trim().normalize("NFC");
  const prefix = /^(đổi|thay|replace)\s+/iu.exec(input);
  if (!prefix) return { error: "syntax" };
  const body = input.slice(prefix[0].length);
  const separators = [];
  let quote = "";
  for (let i = 0; i < body.length; i++) {
    const char = body[i];
    if (quote) {
      if (char === quote) quote = "";
      continue;
    }
    if ((i === 0 || /\s/u.test(body[i - 1])) && ['"', "'", "“", "`"].includes(char)) {
      quote = char === "“" ? "”" : char;
      continue;
    }
    const separator = /^(\s+(?:thành|bằng|with)\s+)/iu.exec(body.slice(i));
    if (separator) {
      separators.push({ start: i, end: i + separator[0].length });
      i += separator[0].length - 1;
    }
  }
  if (quote || separators.length !== 1) return { error: "syntax" };
  const separator = separators[0];
  const unquote = (value) => {
    const pairs = { '"': '"', "'": "'", "“": "”", "`": "`" };
    const trimmed = value.trim();
    return pairs[trimmed[0]] === trimmed[trimmed.length - 1] ? trimmed.slice(1, -1) : trimmed;
  };
  const source = unquote(body.slice(0, separator.start));
  const replacement = unquote(body.slice(separator.end).replace(/[.!?]\s*$/u, ""));
  if (!source || !replacement) return { error: "syntax" };
  return { source, replacement };
}

function quickEditMatches(text, source) {
  const find = (variants) => {
    const alternatives = [...new Set(variants.flatMap((value) => [value.normalize("NFC"), value.normalize("NFD")]))]
      .map((value) => value.split(/\s+/u).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^\\S\\r\\n]+"));
    const expression = new RegExp(alternatives.map((value) => `(?:${value})`).join("|"), "giu");
    return [...text.matchAll(expression)].filter((match) => {
      const before = text.slice(0, match.index).match(/.$/u)?.[0] ?? "";
      const after = text.slice(match.index + match[0].length).match(/^./u)?.[0] ?? "";
      return !/[\p{L}\p{M}\p{N}_$]/u.test(before + after);
    }).map((match) => ({ start: match.index, end: match.index + match[0].length }));
  };
  const literal = find([source]);
  if (literal.length) return literal;
  // Dictation may write a spoken quantity as digits. Only allow this fallback with a unit.
  const quantity = /^(một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|one|two|three|four|five|six|seven|eight|nine|ten|[1-9]|10)\s+(giây|phút|giờ|ngày|lần|ms|seconds?|minutes?|hours?|times?)$/iu.exec(source);
  if (!quantity) return [];
  const groups = [
    ["một", "one", "1"], ["hai", "two", "2"], ["ba", "three", "3"], ["bốn", "four", "4"],
    ["năm", "five", "5"], ["sáu", "six", "6"], ["bảy", "seven", "7"], ["tám", "eight", "8"],
    ["chín", "nine", "9"], ["mười", "ten", "10"],
  ];
  const group = groups.find((values) => values.includes(quantity[1].toLowerCase()));
  return find(group.map((value) => value + " " + quantity[2]));
}

function previewQuickEdit(text, command, occurrence) {
  const parsed = parseQuickEdit(command);
  if (parsed.error) return parsed;
  const matches = quickEditMatches(text, parsed.source);
  if (!matches.length) return { error: "notFound" };
  if (matches.length > 1 && occurrence === undefined) return { error: "ambiguous", matches };
  const match = occurrence === undefined ? matches[0] : matches.find((value) => value.start === occurrence);
  if (!match) return { error: "stale" };
  const result = text.slice(0, match.start) + parsed.replacement + text.slice(match.end);
  if (result.length > 2000) return { error: "tooLong" };
  return { text: result, matches, start: match.start };
}
