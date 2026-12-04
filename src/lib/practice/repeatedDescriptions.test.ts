import { test } from "node:test";
import assert from "node:assert/strict";

import { dropRepeatedDescriptions } from "./repeatedDescriptions.ts";

test("a description of one item only is kept", () => {
  const out = dropRepeatedDescriptions([{ description: "Đọc email." }, { description: "Đọc thông báo." }]);
  assert.deepEqual(out.map((i) => i.description), ["Đọc email.", "Đọc thông báo."]);
});

test("the same sentence on two cards is shown on none", () => {
  const out = dropRepeatedDescriptions([
    { id: 1, description: "Đề luyện tập do BreadTrans biên soạn." },
    { id: 2, description: " đề luyện tập do BreadTrans biên soạn. " },
    { id: 3, description: "Mua sắm." },
  ]);
  assert.deepEqual(out.map((i) => i.description), [undefined, undefined, "Mua sắm."]);
  assert.deepEqual(out.map((i) => i.id), [1, 2, 3]);
});

test("missing and blank descriptions stay missing", () => {
  const out = dropRepeatedDescriptions([{ description: null }, { description: "  " }, {}]);
  assert.deepEqual(out.map((i) => i.description), [undefined, undefined, undefined]);
});
