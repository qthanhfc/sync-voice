"use strict";

const defaultVocabularyText = [
  "java script => JavaScript",
  "type script => TypeScript",
  "git hub => GitHub",
  "git lab => GitLab",
  "node js => Node.js",
  "next js => Next.js",
  "react js => React",
  "vue js => Vue.js",
  "vs code => VS Code",
  "api => API",
  "json => JSON",
  "http => HTTP",
  "https => HTTPS",
  "html => HTML",
  "css => CSS",
  "sql => SQL",
  "ui => UI",
  "ux => UX",
].join("\n");

function vocabularyKey(text) {
  return text.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
}

function parseVocabulary(text) {
  if (typeof text !== "string" || text.length > 8192) return { error: true };
  const rules = [];
  const seen = new Set();
  for (const [index, line] of text.split(/\r\n|\r|\n/u).entries()) {
    if (!line.trim()) continue;
    const separator = line.indexOf("=>");
    const source = line.slice(0, separator).trim().normalize("NFC");
    const target = line.slice(separator + 2).trim();
    const key = vocabularyKey(source);
    if (separator < 0 || !source || !target || source.length > 80 || target.length > 80 ||
        /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(source + target) ||
        seen.has(key) || rules.length >= 100) {
      return { error: true, line: index + 1 };
    }
    seen.add(key);
    rules.push({ source, target, key });
  }
  return { rules };
}

function protectedTextRanges(text, { numbers = true } = {}) {
  const protectedRanges = [];
  const protectedText = /```[\s\S]*?(?:```|$)|`[^`]*(?:`|$)|"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|(?:https?:\/\/|www\.)[^\s<>"'`]+/gu;
  for (const match of text.matchAll(protectedText)) {
    protectedRanges.push([match.index, match.index + match[0].length]);
  }
  // Leave filenames, paths, email addresses and compound identifiers as written.
  for (const match of text.matchAll(/[^\s"'`<>(){}\[\],;!?]+/gu)) {
    if (!numbers && /^[+-]?\d+(?:[.,]\d+)*[.%]?$/u.test(match[0])) continue;
    if (/[\\/@_]|[\p{L}\p{N}]\.[\p{L}\p{N}]|[\p{Ll}\p{Nd}]\p{Lu}|^\p{Lu}{2,}\p{Ll}/u.test(match[0])) {
      protectedRanges.push([match.index, match.index + match[0].length]);
    }
  }
  for (const match of text.matchAll(/^[\t ]*(?:const|let|var|func|function|class|import|package|return)\b[^\r\n]*/gmu)) {
    protectedRanges.push([match.index, match.index + match[0].length]);
  }
  return protectedRanges;
}

function suggestVocabulary(text, rules) {
  if (!text || !rules.length) return { text, changes: 0 };
  const protectedRanges = protectedTextRanges(text);
  const replacements = new Map(rules.map((rule) => [rule.key, rule.target]));
  const alternatives = [...rules].sort((a, b) => b.source.length - a.source.length).flatMap((rule) => {
    return [...new Set([rule.source, rule.source.normalize("NFD")])].map((source) => {
      return source.split(/\s+/u).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join("[^\\S\\r\\n]+");
    });
  });
  const matcher = new RegExp(alternatives.map((part) => `(?:${part})`).join("|"), "giu");
  const wordBoundary = /[\p{L}\p{M}\p{N}_$-]/u;
  let changes = 0;
  const corrected = text.replace(matcher, (match, offset) => {
    const end = offset + match.length;
    const before = text.slice(0, offset).match(/.$/u)?.[0] ?? "";
    const after = text.slice(end).match(/^./u)?.[0] ?? "";
    if (before === "." || wordBoundary.test(before) || wordBoundary.test(after) ||
        protectedRanges.some(([start, stop]) => offset < stop && end > start)) return match;
    const replacement = replacements.get(vocabularyKey(match));
    if (replacement === undefined || replacement === match) return match;
    changes++;
    return replacement;
  });
  return { text: corrected, changes };
}
