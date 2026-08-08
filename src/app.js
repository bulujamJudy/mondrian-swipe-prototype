import {
  createInitialPartition,
  splitByGesture,
  tryMergeAcrossDivider,
} from "./partition.js";
import { createImageSampler } from "./colorSampler.js";
import {
  DEFAULT_STROKE_WIDTH,
  formatStrokeWidth,
  normalizeStrokeWidth,
} from "./strokeWidth.js";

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
  const file = event.target.files?.[0];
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

function rangesOverlap(a1, a2, b1, b2) {
  return Math.min(a2, b2) - Math.max(a1, b1) > 0;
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
