(function () {
  const EPS = 1e-8;
  const MIN_SIZE = 0.02;
  const SNAP_TOLERANCE = 0.035;
  const DEFAULT_STROKE_WIDTH = 11;
  const MIN_STROKE_WIDTH = 4;
  const MAX_STROKE_WIDTH = 32;

  function normalizeStrokeWidth(value) {
    const parsed = Number.parseInt(value, 10);
    if (!Number.isFinite(parsed)) return DEFAULT_STROKE_WIDTH;
    return Math.min(MAX_STROKE_WIDTH, Math.max(MIN_STROKE_WIDTH, parsed));
  }

  function formatStrokeWidth(value) {
    return `${normalizeStrokeWidth(value)}px`;
  }

  function createInitialPartition(sampleColor) {
    return [makeRect(0, 0, 1, 1, sampleColor)];
  }

  function splitByGesture(rects, gesture, sampleColor) {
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
      const edgeStart = direction === "horizontal" ? rect.y : rect.x;
      const edgeEnd = direction === "horizontal" ? rect.y + rect.h : rect.x + rect.w;

      if (
        !rangesOverlap(spanStart, spanEnd, rectStart, rectEnd) ||
        splitAt <= edgeStart + MIN_SIZE ||
        splitAt >= edgeEnd - MIN_SIZE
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
    return candidates[0] ? candidates[0].line : splitAt;
  }

  function tryMergeAcrossDivider(rects, gesture, sampleColor) {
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

  function collectMergeCandidates(rects, gesture) {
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

  function formsFilledRectangle(rects) {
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

  function createImageSampler(image) {
    const source = document.createElement("canvas");
    const width = 320;
    const height = Math.max(1, Math.round((image.naturalHeight / image.naturalWidth) * width));

    source.width = width;
    source.height = height;

    const sourceCtx = source.getContext("2d", { willReadFrequently: true });
    sourceCtx.drawImage(image, 0, 0, width, height);

    return function sampleRegion(rect) {
      const sx = clamp(Math.floor(rect.x * width), 0, width - 1);
      const sy = clamp(Math.floor(rect.y * height), 0, height - 1);
      const sw = clamp(Math.ceil(rect.w * width), 1, width - sx);
      const sh = clamp(Math.ceil(rect.h * height), 1, height - sy);
      const data = sourceCtx.getImageData(sx, sy, sw, sh).data;
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;

      for (let i = 0; i < data.length; i += 16) {
        const alpha = data[i + 3] / 255;
        r += data[i] * alpha;
        g += data[i + 1] * alpha;
        b += data[i + 2] * alpha;
        count += alpha;
      }

      if (count === 0) return "rgb(238 235 222)";
      return `rgb(${Math.round(r / count)} ${Math.round(g / count)} ${Math.round(b / count)})`;
    };
  }

  const canvas = document.querySelector("#artCanvas");
  const ctx = canvas.getContext("2d");
  const imageInput = document.querySelector("#imageInput");
  const sampleButton = document.querySelector("#sampleButton");
  const undoButton = document.querySelector("#undoButton");
  const resetButton = document.querySelector("#resetButton");
  const strokeWidthInput = document.querySelector("#strokeWidth");
  const strokeWidthValue = document.querySelector("#strokeWidthValue");
  const status = document.querySelector("#status");
  const sourcePreview = document.querySelector("#sourcePreview");

  const MERGE_TOLERANCE = 0.018;
  const MIN_GESTURE = 0.012;

  let sampleColor = () => "rgb(238 235 222)";
  let rects = createInitialPartition(sampleColor);
  let history = [];
  let pointerStart = null;
  let activeImageUrl = "";
  let strokeWidth = DEFAULT_STROKE_WIDTH;

  render();
  runDemoIfRequested();

  imageInput.addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    await loadImage(URL.createObjectURL(file));
  });

  sampleButton.addEventListener("click", () => {
    loadBuiltInSample();
  });

  undoButton.addEventListener("click", () => {
    const previous = history.pop();
    if (!previous) return;
    rects = previous;
    setStatus(`Undid last move. ${rects.length} rectangle${rects.length === 1 ? "" : "s"}.`);
    render();
  });

  resetButton.addEventListener("click", () => {
    history = [];
    rects = createInitialPartition(sampleColor);
    setStatus("Reset to one sampled color field.");
    render();
  });

  strokeWidthInput.addEventListener("input", () => {
    strokeWidth = normalizeStrokeWidth(strokeWidthInput.value);
    strokeWidthValue.value = formatStrokeWidth(strokeWidth);
    render();
  });

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointerStart = getCanvasPoint(event);
  });

  canvas.addEventListener("pointerup", (event) => {
    if (!pointerStart) return;

    const pointerEnd = getCanvasPoint(event);
    const gesture = normalizeGesture(pointerStart, pointerEnd);
    pointerStart = null;

    if (gestureLength(gesture) < MIN_GESTURE) {
      setStatus("Make a longer stroke to split or merge.");
      return;
    }

    history.push(rects);
    const mergeGesture = getMergeGesture(gesture);
    const mergeResult = mergeGesture
      ? tryMergeAcrossDivider(rects, mergeGesture, sampleColor)
      : { merged: false, rects };

    if (mergeResult.merged) {
      rects = mergeResult.rects;
      setStatus(`Merged into ${rects.length} rectangle${rects.length === 1 ? "" : "s"}.`);
    } else {
      const next = splitByGesture(rects, gesture, sampleColor);
      if (next.length === rects.length) {
        history.pop();
        setStatus("That stroke was too close to an edge to create a useful rectangle.");
        return;
      }
      rects = next;
      setStatus(`Split into ${rects.length} rectangle${rects.length === 1 ? "" : "s"}.`);
    }

    render();
  });

  canvas.addEventListener("pointercancel", () => {
    pointerStart = null;
  });

  async function loadImage(url) {
    try {
      const image = new Image();
      if (url.startsWith("http")) image.crossOrigin = "anonymous";
      image.src = url;
      await image.decode();

      if (activeImageUrl.startsWith("blob:")) URL.revokeObjectURL(activeImageUrl);
      activeImageUrl = url;
      sourcePreview.src = url;
      sourcePreview.classList.add("loaded");
      sampleColor = createImageSampler(image);
      history = [];
      rects = createInitialPartition(sampleColor);
      setStatus("Image loaded. Swipe through the canvas to split the first color field.");
      render();
    } catch (error) {
      setStatus(`Could not read that image: ${error.message}`);
    }
  }

  async function loadBuiltInSample() {
    const sample = document.createElement("canvas");
    sample.width = 900;
    sample.height = 900;
    const sampleCtx = sample.getContext("2d");
    sampleCtx.fillStyle = "rgb(230 226 214)";
    sampleCtx.fillRect(0, 0, 900, 900);
    sampleCtx.fillStyle = "rgb(190 28 27)";
    sampleCtx.fillRect(260, 90, 560, 560);
    sampleCtx.fillStyle = "rgb(26 84 145)";
    sampleCtx.fillRect(80, 650, 190, 190);
    sampleCtx.fillStyle = "rgb(224 198 47)";
    sampleCtx.fillRect(760, 710, 80, 130);
    sampleCtx.fillStyle = "rgb(24 23 20)";
    sampleCtx.fillRect(250, 80, 18, 760);
    sampleCtx.fillRect(80, 630, 760, 18);

    await loadImage(sample.toDataURL("image/png"));
  }

  async function runDemoIfRequested() {
    const demo = new URLSearchParams(window.location.search).get("demo");
    if (!demo) return;

    await loadBuiltInSample();
    history.push(rects);
    rects = splitByGesture(rects, { x1: 0.05, y1: 0.32, x2: 0.95, y2: 0.32 }, sampleColor);
    rects = splitByGesture(rects, { x1: 0.28, y1: 0.05, x2: 0.28, y2: 0.95 }, sampleColor);
    rects = splitByGesture(rects, { x1: 0.05, y1: 0.78, x2: 0.95, y2: 0.78 }, sampleColor);
    setStatus("Demo loaded: sample image split into image-sampled rectangles.");
    render();
  }

  function render() {
    const size = getCanvasSize();
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "rgb(18 17 15)";
    ctx.fillRect(0, 0, size, size);

    for (const rect of rects) {
      ctx.fillStyle = rect.color;
      ctx.fillRect(rect.x * size, rect.y * size, rect.w * size, rect.h * size);
    }

    ctx.lineWidth = strokeWidth * (window.devicePixelRatio || 1);
    ctx.strokeStyle = "rgb(18 17 15)";
    ctx.lineJoin = "miter";

    for (const rect of rects) {
      ctx.strokeRect(rect.x * size, rect.y * size, rect.w * size, rect.h * size);
    }
  }

  function getCanvasSize() {
    const box = canvas.getBoundingClientRect();
    const displaySize = Math.min(box.width, box.height);
    const pixelRatio = window.devicePixelRatio || 1;
    const needed = Math.round(displaySize * pixelRatio);

    if (canvas.width !== needed || canvas.height !== needed) {
      canvas.width = needed;
      canvas.height = needed;
    }

    return needed;
  }

  function getCanvasPoint(event) {
    const box = canvas.getBoundingClientRect();
    return {
      x: clamp((event.clientX - box.left) / box.width, 0, 1),
      y: clamp((event.clientY - box.top) / box.height, 0, 1),
    };
  }

  function normalizeGesture(start, end) {
    const horizontal = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y);

    if (horizontal) {
      const y = clamp((start.y + end.y) / 2, 0, 1);
      return { x1: start.x, y1: y, x2: end.x, y2: y };
    }

    const x = clamp((start.x + end.x) / 2, 0, 1);
    return { x1: x, y1: start.y, x2: x, y2: end.y };
  }

  function getMergeGesture(gesture) {
    const horizontal = Math.abs(gesture.x2 - gesture.x1) >= Math.abs(gesture.y2 - gesture.y1);
    const crossed = horizontal ? findCrossedVerticalDivider(gesture) : findCrossedHorizontalDivider(gesture);
    if (crossed) return crossed;
    return horizontal ? findNearbyHorizontalDivider(gesture) : findNearbyVerticalDivider(gesture);
  }

  function findCrossedVerticalDivider(gesture) {
    const y = gesture.y1;
    const xMin = Math.min(gesture.x1, gesture.x2);
    const xMax = Math.max(gesture.x1, gesture.x2);

    for (const rect of rects) {
      for (const x of [rect.x, rect.x + rect.w]) {
        if (x > xMin && x < xMax && y > rect.y && y < rect.y + rect.h) {
          return { x1: x, y1: y - MERGE_TOLERANCE, x2: x, y2: y + MERGE_TOLERANCE };
        }
      }
    }

    return null;
  }

  function findCrossedHorizontalDivider(gesture) {
    const x = gesture.x1;
    const yMin = Math.min(gesture.y1, gesture.y2);
    const yMax = Math.max(gesture.y1, gesture.y2);

    for (const rect of rects) {
      for (const y of [rect.y, rect.y + rect.h]) {
        if (y > yMin && y < yMax && x > rect.x && x < rect.x + rect.w) {
          return { x1: x - MERGE_TOLERANCE, y1: y, x2: x + MERGE_TOLERANCE, y2: y };
        }
      }
    }

    return null;
  }

  function findNearbyHorizontalDivider(gesture) {
    const y = gesture.y1;
    const xMin = Math.min(gesture.x1, gesture.x2);
    const xMax = Math.max(gesture.x1, gesture.x2);

    for (const rect of rects) {
      for (const lineY of [rect.y, rect.y + rect.h]) {
        if (
          Math.abs(lineY - y) < MERGE_TOLERANCE &&
          rangesOverlap(xMin, xMax, rect.x, rect.x + rect.w)
        ) {
          return { ...gesture, y1: lineY, y2: lineY };
        }
      }
    }

    return null;
  }

  function findNearbyVerticalDivider(gesture) {
    const x = gesture.x1;
    const yMin = Math.min(gesture.y1, gesture.y2);
    const yMax = Math.max(gesture.y1, gesture.y2);

    for (const rect of rects) {
      for (const lineX of [rect.x, rect.x + rect.w]) {
        if (
          Math.abs(lineX - x) < MERGE_TOLERANCE &&
          rangesOverlap(yMin, yMax, rect.y, rect.y + rect.h)
        ) {
          return { ...gesture, x1: lineX, x2: lineX };
        }
      }
    }

    return null;
  }

  function gestureLength(gesture) {
    return Math.hypot(gesture.x2 - gesture.x1, gesture.y2 - gesture.y1);
  }

  function setStatus(message) {
    status.textContent = message;
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  window.addEventListener("resize", render);
})();
