import test from "node:test";
import assert from "node:assert/strict";

import {
  createInitialPartition,
  splitByGesture,
  tryMergeAcrossDivider,
} from "../src/partition.js";

const sampler = (rect) =>
  `${rect.x.toFixed(2)},${rect.y.toFixed(2)},${rect.w.toFixed(2)},${rect.h.toFixed(2)}`;

test("a horizontal swipe splits every touched rectangle at the exact y position", () => {
  let rects = createInitialPartition(sampler);
  rects = splitByGesture(rects, { x1: 0, y1: 0.5, x2: 1, y2: 0.5 }, sampler);

  assert.equal(rects.length, 2);
  assert.deepEqual(
    rects.map((rect) => [rect.x, rect.y, rect.w, rect.h]),
    [
      [0, 0, 1, 0.5],
      [0, 0.5, 1, 0.5],
    ],
  );
  assert.deepEqual(
    rects.map((rect) => rect.color),
    ["0.00,0.00,1.00,0.50", "0.00,0.50,1.00,0.50"],
  );
});

test("a partial vertical swipe only splits rectangles intersected by the stroke span", () => {
  let rects = createInitialPartition(sampler);
  rects = splitByGesture(rects, { x1: 0, y1: 0.5, x2: 1, y2: 0.5 }, sampler);
  rects = splitByGesture(rects, { x1: 0.25, y1: 0, x2: 0.25, y2: 0.45 }, sampler);

  assert.equal(rects.length, 3);
  assert.deepEqual(
    rects.map((rect) => [rect.x, rect.y, rect.w, rect.h]),
    [
      [0, 0, 0.25, 0.5],
      [0.25, 0, 0.75, 0.5],
      [0, 0.5, 1, 0.5],
    ],
  );
});

test("merge succeeds only when crossed neighbors form one rectangle", () => {
  let rects = createInitialPartition(sampler);
  rects = splitByGesture(rects, { x1: 0, y1: 0.5, x2: 1, y2: 0.5 }, sampler);
  rects = splitByGesture(rects, { x1: 0.25, y1: 0, x2: 0.25, y2: 0.45 }, sampler);
  rects = splitByGesture(rects, { x1: 0.75, y1: 0.55, x2: 0.75, y2: 1 }, sampler);

  const invalid = tryMergeAcrossDivider(rects, { x1: 0.25, y1: 0.25, x2: 0.25, y2: 0.75 }, sampler);
  assert.equal(invalid.merged, false);
  assert.equal(invalid.rects.length, 4);

  const valid = tryMergeAcrossDivider(rects, { x1: 0.25, y1: 0.245, x2: 0.25, y2: 0.255 }, sampler);
  assert.equal(valid.merged, true);
  assert.deepEqual(
    valid.rects.map((rect) => [rect.x, rect.y, rect.w, rect.h]),
    [
      [0, 0, 1, 0.5],
      [0, 0.5, 0.75, 0.5],
      [0.75, 0.5, 0.25, 0.5],
    ],
  );
  assert.equal(valid.rects[0].color, "0.00,0.00,1.00,0.50");
});

test("a split near an existing parallel divider snaps to align with it", () => {
  let rects = createInitialPartition(sampler);
  rects = splitByGesture(rects, { x1: 0, y1: 0.5, x2: 1, y2: 0.5 }, sampler);
  rects = splitByGesture(rects, { x1: 0.48, y1: 0, x2: 0.48, y2: 0.45 }, sampler);
  rects = splitByGesture(rects, { x1: 0.5, y1: 0.55, x2: 0.5, y2: 1 }, sampler);

  assert.deepEqual(
    rects.map((rect) => [rect.x, rect.y, rect.w, rect.h]),
    [
      [0, 0, 0.48, 0.5],
      [0.48, 0, 0.52, 0.5],
      [0, 0.5, 0.48, 0.5],
      [0.48, 0.5, 0.52, 0.5],
    ],
  );
});
