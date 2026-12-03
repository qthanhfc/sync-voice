import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const { previewQuickEdit } = runInNewContext(
  readFileSync(new URL("./quickedit.js", import.meta.url), "utf8") + "\n({ previewQuickEdit })",
);

test("a spoken replacement changes only the requested phrase", () => {
  assert.equal(previewQuickEdit("Đợi hai giây, không retry lỗi 400 nếu chưa đủ điều kiện.",
    "đổi hai giây thành năm giây").text, "Đợi năm giây, không retry lỗi 400 nếu chưa đủ điều kiện.");
});
test("a spoken quantity can match digits with the same unit", () => {
  assert.equal(previewQuickEdit("Đợi 2 giây rồi thử lại", "đổi hai giây thành năm giây").text, "Đợi năm giây rồi thử lại");
});
test("ambiguous occurrences require an explicit choice", () => {
  const text = "Đợi hai giây, rồi chờ thêm hai giây";
  const suggestion = previewQuickEdit(text, "đổi hai giây thành năm giây");
  assert.equal(suggestion.error, "ambiguous");
  assert.equal(suggestion.matches.length, 2);
  assert.equal(previewQuickEdit(text, "đổi hai giây thành năm giây", suggestion.matches[1].start).text,
    "Đợi hai giây, rồi chờ thêm năm giây");
});
test("word boundaries prevent partial changes to identifiers", () => {
  assert.equal(previewQuickEdit("my_api apiClient", "đổi api thành API").error, "notFound");
});
test("literal quoted phrases can contain separator words", () => {
  assert.equal(previewQuickEdit("Trạng thái thành công", 'đổi "Trạng thái thành công" thành "thất bại"').text, "thất bại");
  assert.equal(previewQuickEdit("Trạng thái thành công", "đổi trạng thái thành công thành thất bại").error, "syntax");
});
test("regular expression and replacement metacharacters remain literal", () => {
  assert.equal(previewQuickEdit("Dùng c++", "replace c++ with $&").text, "Dùng $&");
});
test("dictation punctuation and decomposed Vietnamese are accepted", () => {
  assert.equal(previewQuickEdit("Đợi hai giây".normalize("NFD"), "Đổi hai giây thành năm giây.").text,
    "Đợi ".normalize("NFD") + "năm giây");
});
test("unsupported, stale and oversized changes are rejected", () => {
  assert.equal(previewQuickEdit("hai giây", "hãy đổi nội dung").error, "syntax");
  assert.equal(previewQuickEdit("hai giây", "đổi hai giây thành năm giây", 10).error, "stale");
  assert.equal(previewQuickEdit("a ".repeat(999) + "x", "đổi x thành abc").error, "tooLong");
});
