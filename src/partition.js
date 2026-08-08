const EPS = 1e-8;
const MIN_SIZE = 0.02;
const SNAP_TOLERANCE = 0.035;

export function createInitialPartition(sampleColor) {
  return [makeRect(0, 0, 1, 1, sampleColor)];
}

export function splitByGesture(rects, gesture, sampleColor) {
  const direction = getDirection(gesture);
  let splitAt = direction === "horizontal" ? gesture.y1 : gesture.x1;
  const spanStart = Math.min(
    direction === "horizontal" ? gesture.x1 : gesture.y1,
    direction === "horizontal" ? gesture.x2 : gesture.y2,
  );
  const spanEnd = Math.max(
    direction === "horizontal" ? gesture.x1 : gesture.y1,
    direction === "horizontal" ? gesture.x2 : gesture.y2,
  );
  splitAt = findSnapCoordinate(rects, direction, splitAt);

  return rects.flatMap((rect) => {
    const rectStart = direction === "horizontal" ? rect.x : rect.y;
    const rectEnd = direction === "horizontal" ? rect.x + rect.w : rect.y + rect.h;

    if (
      !rangesOverlap(spanStart, spanEnd, rectStart, rectEnd) ||
      splitAt <= (direction === "horizontal" ? rect.y : rect.x) + MIN_SIZE ||
      splitAt >= (direction === "horizontal" ? rect.y + rect.h : rect.x + rect.w) - MIN_SIZE
    ) {
      return [rect];
    }

    if (direction === "horizontal") {
      return [
        makeRect(rect.x, rect.y, rect.w, splitAt - rect.y, sampleColor),
        makeRect(rect.x, splitAt, rect.w, rect.y + rect.h - splitAt, sampleColor),
      ];
    }

    return [
      makeRect(rect.x, rect.y, splitAt - rect.x, rect.h, sampleColor),
      makeRect(splitAt, rect.y, rect.x + rect.w - splitAt, rect.h, sampleColor),
    ];
  });
}

function findSnapCoordinate(rects, direction, splitAt) {
  const candidates = [];

  for (const rect of rects) {
    const lines = direction === "horizontal"
      ? [rect.y, rect.y + rect.h]
      : [rect.x, rect.x + rect.w];
    for (const line of lines) {
      if (line <= EPS || line >= 1 - EPS) continue;
      const distance = Math.abs(line - splitAt);
      if (distance > EPS && distance <= SNAP_TOLERANCE) {
        candidates.push({ line, distance });
      }
    }
  }

  candidates.sort((a, b) => a.distance - b.distance);
  return candidates[0]?.line ?? splitAt;
}

export function tryMergeAcrossDivider(rects, gesture, sampleColor) {
  const selected = collectMergeCandidates(rects, gesture);

  if (selected.length < 2 || !formsFilledRectangle(selected)) {
    return { merged: false, rects };
  }

  const bounds = getBounds(selected);
  const selectedIds = new Set(selected.map((rect) => rect.id));
  const mergedRect = makeRect(bounds.x, bounds.y, bounds.w, bounds.h, sampleColor);

  return {
    merged: true,
    rects: [
      mergedRect,
      ...rects.filter((rect) => !selectedIds.has(rect.id)),
    ].sort(readingOrder),
  };
}

export function collectMergeCandidates(rects, gesture) {
  const direction = getDirection(gesture);
  const line = direction === "horizontal" ? gesture.y1 : gesture.x1;
  const spanStart = Math.min(
    direction === "horizontal" ? gesture.x1 : gesture.y1,
    direction === "horizontal" ? gesture.x2 : gesture.y2,
  );
  const spanEnd = Math.max(
    direction === "horizontal" ? gesture.x1 : gesture.y1,
    direction === "horizontal" ? gesture.x2 : gesture.y2,
  );

  const touched = rects.filter((rect) => rectIntersectsGesture(rect, gesture));
  const adjacent = rects.filter((rect) => {
    if (direction === "horizontal") {
      return (
        nearlyEqual(rect.y, line) ||
        nearlyEqual(rect.y + rect.h, line)
      ) && rangesOverlap(spanStart, spanEnd, rect.x, rect.x + rect.w);
    }

    return (
      nearlyEqual(rect.x, line) ||
      nearlyEqual(rect.x + rect.w, line)
    ) && rangesOverlap(spanStart, spanEnd, rect.y, rect.y + rect.h);
  });

  return uniqueRects([...touched, ...adjacent]);
}

function rectIntersectsGesture(rect, gesture) {
  const direction = getDirection(gesture);
  const line = direction === "horizontal" ? gesture.y1 : gesture.x1;
  const spanStart = Math.min(
    direction === "horizontal" ? gesture.x1 : gesture.y1,
    direction === "horizontal" ? gesture.x2 : gesture.y2,
  );
  const spanEnd = Math.max(
    direction === "horizontal" ? gesture.x1 : gesture.y1,
    direction === "horizontal" ? gesture.x2 : gesture.y2,
  );

  if (direction === "horizontal") {
    return line >= rect.y - EPS &&
      line <= rect.y + rect.h + EPS &&
      rangesOverlap(spanStart, spanEnd, rect.x, rect.x + rect.w);
  }

  return line >= rect.x - EPS &&
    line <= rect.x + rect.w + EPS &&
    rangesOverlap(spanStart, spanEnd, rect.y, rect.y + rect.h);
}

export function formsFilledRectangle(rects) {
  const bounds = getBounds(rects);
  const area = rects.reduce((sum, rect) => sum + rect.w * rect.h, 0);

  return nearlyEqual(area, bounds.w * bounds.h) && !hasOverlap(rects);
}

function hasOverlap(rects) {
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i];
      const b = rects[j];
      const overlapW = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapH = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (overlapW > EPS && overlapH > EPS) return true;
    }
  }

  return false;
}

function getBounds(rects) {
  const minX = Math.min(...rects.map((rect) => rect.x));
  const minY = Math.min(...rects.map((rect) => rect.y));
  const maxX = Math.max(...rects.map((rect) => rect.x + rect.w));
  const maxY = Math.max(...rects.map((rect) => rect.y + rect.h));

  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

function makeRect(x, y, w, h, sampleColor) {
  const rect = {
    id: crypto.randomUUID(),
    x: round(x),
    y: round(y),
    w: round(w),
    h: round(h),
  };

  return { ...rect, color: sampleColor(rect) };
}

function getDirection(gesture) {
  return Math.abs(gesture.x2 - gesture.x1) >= Math.abs(gesture.y2 - gesture.y1)
    ? "horizontal"
    : "vertical";
}

function rangesOverlap(a1, a2, b1, b2) {
  return Math.min(a2, b2) - Math.max(a1, b1) > EPS;
}

function nearlyEqual(a, b) {
  return Math.abs(a - b) < EPS;
}

function uniqueRects(rects) {
  return [...new Map(rects.map((rect) => [rect.id, rect])).values()];
}

function readingOrder(a, b) {
  return a.y - b.y || a.x - b.x;
}

function round(value) {
  return Math.round(value * 1_000_000) / 1_000_000;
}
