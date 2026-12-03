import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const { defaultVocabularyText, parseVocabulary, suggestVocabulary } = runInNewContext(
  readFileSync(new URL("./vocabulary.js", import.meta.url), "utf8") +
  "\n({ defaultVocabularyText, parseVocabulary, suggestVocabulary })",
);

function correct(text, dictionary = defaultVocabularyText) {
  const parsed = parseVocabulary(dictionary);
  assert.equal(parsed.error, undefined);
  return structuredClone(suggestVocabulary(text, parsed.rules));
}

test("technical terms in a Vietnamese-English prompt keep the surrounding request", () => {
  const result = correct("Thêm api bằng type script, dùng node js rồi gửi json lên git hub");
  assert.equal(result.text, "Thêm API bằng TypeScript, dùng Node.js rồi gửi JSON lên GitHub");
  assert.equal(result.changes, 5);
});

test("numbers, negation and ordinary Vietnamese are preserved", () => {
  const text = "Không retry lỗi 400; tối đa 2 lần, đợi 1.5 giây. Tôi đang go và react.";
  assert.deepEqual(correct(text), { text, changes: 0 });
});

test("paths, URLs, email addresses and compound identifiers are preserved", () => {
  const text = "apiClient my_api API_URL app.api /src/api.js C:\\api\\json.txt api-client $api https://example.com/?api=json dev@api.test";
  assert.deepEqual(correct(text), { text, changes: 0 });
});

test("quoted literals and code remain unchanged while prose can be corrected", () => {
  const text = "Sửa api bên ngoài, giữ `api` và \"json\" cùng 'api'.\n```js\nconst api = json;\n```\nconst api = json;\nDùng json tiếp";
  const result = correct(text);
  assert.equal(result.text, "Sửa API bên ngoài, giữ `api` và \"json\" cùng 'api'.\n```js\nconst api = json;\n```\nconst api = json;\nDùng JSON tiếp");
  assert.equal(result.changes, 2);
});

test("an unfinished code span remains untouched", () => {
  assert.equal(correct("Dùng api rồi `api và json").text, "Dùng API rồi `api và json");
});

test("matching uses Unicode boundaries and leaves parts of words alone", () => {
  assert.equal(correct("đapi xapi apiX api2 (api), api").text, "đapi xapi apiX api2 (API), API");
});

test("sentence punctuation does not prevent corrections or change dotted identifiers", () => {
  assert.equal(correct("Dùng api. Tiếp theo là json! Giữ .api và api.value").text,
    "Dùng API. Tiếp theo là JSON! Giữ .api và api.value");
});

test("multi-word terms accept dictation spacing without matching across lines", () => {
  assert.equal(correct("Dùng TYPE\u00a0  SCRIPT và type\nscript").text, "Dùng TypeScript và type\nscript");
});

test("custom Vietnamese aliases accept decomposed accents without normalizing other text", () => {
  const prefix = "Thêm chức năng ".normalize("NFD");
  const source = "ây pi ai".normalize("NFD");
  assert.equal(correct(prefix + source, "ây pi ai => API").text, prefix + "API");
});

test("the longest alias wins and replacement text is not processed again", () => {
  assert.equal(correct("a b rồi a", "a => b\nb => c\na b => X").text, "X rồi b");
});

test("aliases and replacement values are literal rather than regular expressions", () => {
  assert.equal(correct("Dùng c++ và a+b", "c++ => C++\na+b => $&").text, "Dùng C++ và $&");
});

test("an empty vocabulary keeps text unchanged", () => {
  assert.deepEqual(correct("api và json", "\n "), { text: "api và json", changes: 0 });
});

test("invalid or ambiguous dictionary entries are rejected with a line number", () => {
  for (const text of ["api", " => API", "api => ", "api => API\nAPI => something", "a => b\na\u0000 => c"]) {
    const parsed = parseVocabulary(text);
    assert.equal(parsed.error, true);
    assert.ok(parsed.line > 0);
  }
});

test("dictionary size and entry length are bounded", () => {
  assert.equal(parseVocabulary("a".repeat(8193)).error, true);
  assert.equal(parseVocabulary("a".repeat(81) + " => A").error, true);
  assert.equal(parseVocabulary("a => " + "A".repeat(81)).error, true);
  const entries = Array.from({ length: 100 }, (_, i) => `word${i} => Term${i}`);
  assert.equal(parseVocabulary(entries.join("\n")).rules.length, 100);
  assert.equal(parseVocabulary([...entries, "extra => Extra"].join("\n")).error, true);
});
