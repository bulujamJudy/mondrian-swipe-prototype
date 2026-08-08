import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_STROKE_WIDTH,
  formatStrokeWidth,
  normalizeStrokeWidth,
} from "../src/strokeWidth.js";

test("stroke width values are clamped to the supported slider range", () => {
  assert.equal(normalizeStrokeWidth("-10"), 4);
  assert.equal(normalizeStrokeWidth("18"), 18);
  assert.equal(normalizeStrokeWidth("80"), 32);
});

test("invalid stroke width input falls back to the default", () => {
  assert.equal(normalizeStrokeWidth("wide"), DEFAULT_STROKE_WIDTH);
});

test("stroke width labels are formatted in pixels", () => {
  assert.equal(formatStrokeWidth(14), "14px");
});
