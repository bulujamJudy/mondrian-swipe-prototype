export function createImageSampler(image) {
  const source = document.createElement("canvas");
  const width = 320;
  const height = Math.max(1, Math.round((image.naturalHeight / image.naturalWidth) * width));

  source.width = width;
  source.height = height;

  const ctx = source.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, width, height);

  return function sampleRegion(rect) {
    const sx = clamp(Math.floor(rect.x * width), 0, width - 1);
    const sy = clamp(Math.floor(rect.y * height), 0, height - 1);
    const sw = clamp(Math.ceil(rect.w * width), 1, width - sx);
    const sh = clamp(Math.ceil(rect.h * height), 1, height - sy);
    const data = ctx.getImageData(sx, sy, sw, sh).data;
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

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
