import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const { cleanSpeechText } = runInNewContext(
  ["./vocabulary.js", "./cleanup.js"].map((path) => readFileSync(new URL(path, import.meta.url), "utf8")).join("\n") +
  "\n({ cleanSpeechText })",
);

for (const [name, input, expected] of [
  ["the requested self-correction", "ba lần, à hai lần thôi", "hai lần."],
  ["an unpunctuated but explicit correction", "Thử ba lần à hai lần thôi", "Thử hai lần."],
  ["negation and a condition around a repair", "Không quá ba lần, à hai lần thôi, chỉ khi timeout", "Không quá hai lần, chỉ khi timeout."],
  ["a conditional retry request", "Ừm, thử lại ba lần, à hai lần thôi, chỉ khi timeout và không retry lỗi 400", "thử lại hai lần, chỉ khi timeout và không retry lỗi 400."],
  ["larger spoken Vietnamese quantities", "Thử ba mươi lần, ý là hai mươi mốt lần nếu cần", "Thử hai mươi mốt lần nếu cần."],
  ["an explicit English repair", "Retry three times, actually two times only if timeout", "Retry two times only if timeout."],
  ["decimal quantity spellings", "Đợi 1,5 giây, à 2,5 giây thôi nếu lỗi -400", "Đợi 2,5 giây nếu lỗi -400."],
  ["chained repairs", "Thử ba lần, à hai lần, à một lần thôi", "Thử một lần."],
  ["independent repairs", "Thử 3 lần, à 2 lần thôi và đợi 5 giây, à 4 giây thôi nếu timeout", "Thử 2 lần và đợi 4 giây nếu timeout."],
  ["unambiguous filler words", "Ừm, thêm api, um, chỉ khi timeout", "thêm api, chỉ khi timeout."],
  ["fillers without punctuation", "ừm ờ thêm api ừm nếu cần", "thêm api nếu cần."],
  ["a leading interjection", "À, thêm chức năng này", "thêm chức năng này."],
  ["punctuation spacing", "Thêm retry ,nhưng không chạy khi lỗi !", "Thêm retry, nhưng không chạy khi lỗi!"],
  ["all negations and conditions", "Nếu x lớn hơn 3 thì không chạy; chỉ retry khi timeout, trừ khi mã lỗi là 400", "Nếu x lớn hơn 3 thì không chạy; chỉ retry khi timeout, trừ khi mã lỗi là 400."],
  ["numeric separators and time", "Giữ 1.000,50 ms, -2.5%, 10:30 và 3/4 dữ liệu", "Giữ 1.000,50 ms, -2.5%, 10:30 và 3/4 dữ liệu."],
  ["an ambiguous question", "Bạn muốn ba lần à hai lần?", "Bạn muốn ba lần à hai lần?"],
  ["an ambiguous question with dictation punctuation", "Bạn muốn ba lần, à hai lần khi timeout?", "Bạn muốn ba lần, à hai lần khi timeout?"],
  ["an alternative rather than a repair", "Thử ba lần hoặc hai lần", "Thử ba lần hoặc hai lần."],
  ["a different unit", "Thử ba lần, à hai phút thôi", "Thử ba lần, à hai phút thôi."],
  ["case-sensitive data units", "Dùng 3 MB, à 2 mb thôi", "Dùng 3 MB, à 2 mb thôi."],
  ["a negation inside an ambiguous repair", "Thử ba lần, à không, hai lần", "Thử ba lần, à không, hai lần."],
  ["a condition inside an ambiguous repair", "Thử ba lần, à nếu timeout thì hai lần thôi", "Thử ba lần, à nếu timeout thì hai lần thôi."],
  ["other numbers and units", "Thử 3 lần, à 2 lần thôi; không quá 5 giây và 400 lỗi", "Thử 2 lần; không quá 5 giây và 400 lỗi."],
  ["plain code", "const api = json;", "const api = json;"],
  ["an indented code line", "    return api", "    return api"],
  ["code fences", "```text\nba lần, à hai lần thôi\num, api\n```", "```text\nba lần, à hai lần thôi\num, api\n```"],
  ["quoted content and an inline code span", "Giữ \"ba lần, à hai lần thôi\" và `um`", "Giữ \"ba lần, à hai lần thôi\" và `um`"],
  ["a URL with a numeric query", "Xem https://example.com/?timeout=1.5&retry=3", "Xem https://example.com/?timeout=1.5&retry=3"],
  ["an identifier at the end", "Giữ apiClient", "Giữ apiClient"],
  ["a number embedded in an identifier", "Giữ retry3 lần, à 2 lần thôi", "Giữ retry3 lần, à 2 lần thôi."],
  ["a malformed unit suffix", "Thử 3 lần, à 2 lần3", "Thử 3 lần, à 2 lần3."],
  ["a numeric range", "Chạy từ 3 đến 5 lần, à 2 lần thôi", "Chạy từ 3 đến 5 lần, à 2 lần thôi."],
  ["a numeric range with an operator", "Chạy 3 - 5 lần, à 2 lần thôi", "Chạy 3 - 5 lần, à 2 lần thôi."],
  ["an unsupported larger quantity is not partially rewritten", "Thử một triệu ba lần, à hai lần thôi", "Thử một triệu ba lần, à hai lần thôi."],
  ["contrastive negation before a quantity", "Không phải ba lần, à hai lần thôi", "Không phải ba lần, à hai lần thôi."],
  ["ambiguous English negation before a repair", "Do not retry three times, actually two times", "Do not retry three times, actually two times."],
  ["a file path", "Sửa /src/api.js", "Sửa /src/api.js"],
  ["a meaningful emphasis", "Phải rất rất nhanh và không mất dữ liệu", "Phải rất rất nhanh và không mất dữ liệu."],
  ["fillers inside words", "Hàm human không chứa umami", "Hàm human không chứa umami."],
  ["a filler-only draft", "ừm", "ừm"],
  ["a questioning filler-only draft", "Ờ?", "Ờ?"],
  ["an ellipsis-only remainder", "um...", "um..."],
  ["a raw number", "42", "42"],
  ["a single token", "api", "api"],
  ["a clause deliberately left open", "Chỉ chạy nếu:", "Chỉ chạy nếu:"],
]) {
  test(name, () => {
    assert.equal(cleanSpeechText(input), expected);
    assert.equal(cleanSpeechText(expected), expected, "cleanup must be idempotent");
  });
}

test("decomposed Vietnamese can be repaired without normalizing surrounding text", () => {
  const prefix = "Chỉ thử ".normalize("NFD");
  const input = prefix + "ba lần, à hai lần thôi".normalize("NFD");
  assert.equal(cleanSpeechText(input), prefix + "hai lần".normalize("NFD") + ".");
});

test("polarity, conditions and numeric spellings survive filler cleanup", () => {
  for (const condition of ["không", "chưa", "đừng", "chẳng", "chỉ khi", "nếu", "trừ khi", "unless", "not", "never", "only if"]) {
    const input = `Ừm, ${condition} giá trị -1,5 là 0 thì giữ 100% và 3.000 dòng`;
    const cleaned = cleanSpeechText(input);
    assert.ok(cleaned.includes(condition));
    assert.deepEqual(cleaned.match(/[-+]?\d+(?:[.,]\d+)*/gu), input.match(/[-+]?\d+(?:[.,]\d+)*/gu));
    assert.ok(cleaned.includes("100%"));
  }
});
