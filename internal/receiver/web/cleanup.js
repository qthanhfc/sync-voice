"use strict";

function cleanupTokens(text) {
  return [...text.matchAll(/[+-]?\d+(?:[.,]\d+)*|\p{L}[\p{L}\p{M}]*|[^\s]/gu)].map((match) => ({
    raw: match[0], key: match[0].normalize("NFC").toLowerCase(),
    start: match.index, end: match.index + match[0].length,
  }));
}

function spokenQuantityNumber(words) {
  const phrase = words.join(" ");
  if (/^[+-]?\d+(?:[.,]\d+)*$/u.test(phrase)) return true;
  const digit = "(?:một|hai|ba|bốn|năm|sáu|bảy|tám|chín)";
  const last = "(?:một|mốt|hai|ba|bốn|tư|năm|lăm|sáu|bảy|tám|chín)";
  const tens = `(?:mười(?: ${last})?|${digit} mươi(?: ${last})?)`;
  if (new RegExp(`^(?:${digit}|${tens}|${digit} trăm(?: (?:${tens}|(?:linh|lẻ) ${last}))?)$`, "u").test(phrase)) return true;
  return /^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?: (?:one|two|three|four|five|six|seven|eight|nine))?)$/u.test(phrase);
}

function quantityUnit(words) {
  const unit = words.join(" ");
  if (/^(?:lần|giây|phút|giờ|ngày|tuần|tháng|năm|bản ghi|ký tự|dòng|tệp|ms|s|kb|mb|gb|%)$/u.test(unit)) return unit;
  const english = /^(time|second|minute|hour|day|week|month|year|request|byte|token|character|line|file|item|retry|retries)(s)?$/u.exec(unit);
  if (!english) return null;
  return english[1] === "retries" ? "retry" : english[1];
}

function readQuantities(text, tokens, start) {
  const first = tokens[start]?.key ?? "";
  const before = text.slice(0, tokens[start]?.start ?? 0).match(/.$/u)?.[0] ?? "";
  const previous = tokens[start - 1]?.key;
  if (/[\p{L}\p{M}\p{N}_$]/u.test(before) ||
      ["đến", "tới", "từ", "hoặc", "và", "to", "from", "or", "and", "-", "–",
        "mươi", "trăm", "nghìn", "ngàn", "triệu", "tỷ", "linh", "lẻ", "hundred", "thousand", "million", "billion"].includes(previous) ||
      (previous !== undefined && spokenQuantityNumber([previous]))) return [];
  if (!/^[+-]?\d/u.test(first) &&
      !/^(?:một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)$/u.test(first)) return [];
  const quantities = [];
  const words = [];
  for (let end = start; end < Math.min(tokens.length, start + 7); end++) {
    if (end > start && !/^[\t \u00a0]+$/u.test(text.slice(tokens[end - 1].end, tokens[end].start))) break;
    words.push(tokens[end].key);
    if (!spokenQuantityNumber(words)) continue;
    for (const length of [2, 1]) {
      const unitTokens = tokens.slice(end + 1, end + 1 + length);
      if (unitTokens.length !== length ||
          !/^[\t \u00a0]*$/u.test(text.slice(tokens[end].end, unitTokens[0].start)) ||
          (length === 2 && !/^[\t \u00a0]+$/u.test(text.slice(unitTokens[0].end, unitTokens[1].start)))) continue;
      const unit = quantityUnit(unitTokens.map((token) => token.key));
      const after = text.slice(unitTokens[unitTokens.length - 1].end).match(/^./u)?.[0] ?? "";
      if (/[\p{L}\p{M}\p{N}_$]/u.test(after)) continue;
      if (unit) quantities.push({
        start, next: end + 1 + length, end: unitTokens[unitTokens.length - 1].end,
        unit: ["ms", "s", "kb", "mb", "gb"].includes(unit) ? unitTokens[0].raw : unit,
      });
    }
  }
  return quantities;
}

function ambiguousQuantityPrefix(text, offset) {
  const prefix = text.slice(0, offset).split(/[.!?;\r\n]/u).pop().normalize("NFC").toLowerCase().trim();
  const negated = cleanupTokens(prefix).some((token) => ["không", "chưa", "đừng", "chẳng", "not", "never", "no", "cannot"].includes(token.key)) ||
    /\b(?:don't|doesn't|didn't|can't|won't)\b/u.test(prefix);
  if (!negated) return false;
  // An explicit comparison keeps its scope when its bound is corrected.
  return !/(?:^|\s)(?:không (?:quá|dưới|vượt quá|ít hơn|nhiều hơn)|(?:no|not) (?:more|less) than)$/u.test(prefix);
}

function repairSpeechQuantities(text) {
  const tokens = cleanupTokens(text);
  const protectedRanges = protectedTextRanges(text, { numbers: false });
  const edits = [];
  for (let start = 0; start < tokens.length; start++) {
    const oldQuantities = readQuantities(text, tokens, start);
    if (!oldQuantities.length || ambiguousQuantityPrefix(text, tokens[start].start)) continue;
    let repair;
    for (const oldQuantity of oldQuantities) {
      let next = oldQuantity.next;
      let separated = false;
      if (tokens[next]?.key === "," || tokens[next]?.key === "—") {
        separated = true;
        next++;
      }
      const first = tokens[next]?.key;
      const pair = tokens.slice(next, next + 2).map((token) => token.key).join(" ");
      const explicit = ["ý là", "sửa lại", "i mean"].includes(pair);
      if (explicit) next += 2;
      else if (["à", "actually", "sorry"].includes(first)) next++;
      else continue;
      if (tokens[next]?.key === ",") next++;
      for (const newQuantity of readQuantities(text, tokens, next)) {
        if (newQuantity.unit !== oldQuantity.unit) continue;
        const tail = tokens[newQuantity.next]?.key === "thôi";
        if (!separated && !explicit && !tail) continue;
        if (!explicit && !tail && /^[^.!?;\r\n]*\?/u.test(text.slice(newQuantity.end))) continue;
        const end = tail ? tokens[newQuantity.next].end : newQuantity.end;
        const begin = tokens[start].start;
        if (/[\r\n]/u.test(text.slice(begin, end)) ||
            protectedRanges.some(([a, b]) => begin < b && end > a)) continue;
        repair = {
          start: begin, end, next: newQuantity.next + (tail ? 1 : 0),
          text: text.slice(tokens[next].start, newQuantity.end),
        };
        break;
      }
      if (repair) break;
    }
    if (repair) {
      edits.push(repair);
      start = repair.next - 1;
    }
  }
  let result = "";
  let previous = 0;
  for (const edit of edits) {
    result += text.slice(previous, edit.start) + edit.text;
    previous = edit.end;
  }
  return result + text.slice(previous);
}

function replaceSpeechProse(text, expression, replace, { protectNumbers = false } = {}) {
  const ranges = protectedTextRanges(text, { numbers: false });
  if (protectNumbers) {
    for (const match of text.matchAll(/[+-]?\d+(?:[\t \u00a0.,:/-]\d+)*(?:[%‰])?/gu)) {
      ranges.push([match.index, match.index + match[0].length]);
    }
  }
  return text.replace(expression, (...args) => {
    const match = args[0];
    const offset = args[args.length - 2];
    if (ranges.some(([start, end]) => offset < end && offset + match.length > start)) return match;
    return replace(...args);
  });
}

function cleanSpeechText(text) {
  let result = text;
  // Each accepted repair shortens the text. Repeating handles explicit repair chains.
  for (let step = 0; step < 20; step++) {
    const repaired = repairSpeechQuantities(result);
    if (repaired === result) break;
    result = repaired;
  }
  const filler = "(?:ừm|ờm|ờ|umm?|uhh?|erm)";
  for (let step = 0; step < 20; step++) {
    const filtered = replaceSpeechProse(result,
      new RegExp(`(^|[\\t ]+|[.!?;,:][\\t ]*)${filler}(?=[\\t ,.!?;:]|$)[\\t ]*[,;:]?[\\t ]*`, "gimu"),
      (match, before) => before);
    if (filtered === result) break;
    result = filtered;
  }
  result = replaceSpeechProse(result, /(^|[.!?;:][\t ]*)à[\t ]*,[\t ]*/gimu,
    (match, before) => before);
  result = replaceSpeechProse(result, /[\t ]+([,.;:!?])/gu,
    (match, punctuation) => punctuation, { protectNumbers: true });
  result = replaceSpeechProse(result, /([,;:!?])(?=\p{L})/gu,
    (match, punctuation) => punctuation + " ", { protectNumbers: true });
  const ranges = protectedTextRanges(result, { numbers: false });
  if (!ranges.some(([start]) => start === 0)) result = result.trimStart();
  if (!ranges.some(([, end]) => end === result.length)) result = result.trimEnd();
  if (!/[\p{L}\p{N}]/u.test(result)) return text;
  const endProtected = protectedTextRanges(result, { numbers: false })
    .some(([start, end]) => start < result.length && end === result.length);
  if (!endProtected && /\p{L}/u.test(result) && cleanupTokens(result).length > 1 &&
      /[\p{L}\p{M}\p{N})\]]$/u.test(result)) result += ".";
  return result;
}
