const TARGET_WIDTH = 224;
const TARGET_HEIGHT = 224;
const JPEG_QUALITY = 0.55;
let canvas;
let context;
let previousLuma = null;

self.onmessage = async (event) => {
  if (event.data.type !== "process") return;

  const started = performance.now();
  const { bitmap, capturedAt, captureMs, droppedFrames, frameId } = event.data;

  try {
    canvas ??= new OffscreenCanvas(TARGET_WIDTH, TARGET_HEIGHT);
    context ??= canvas.getContext("2d", { willReadFrequently: true });

    context.drawImage(bitmap, 0, 0, TARGET_WIDTH, TARGET_HEIGHT);
    bitmap.close();

    const imageData = context.getImageData(0, 0, TARGET_WIDTH, TARGET_HEIGHT);
    const roi = detectSkinWeightedRoi(imageData);
    const quality = measureQuality(imageData, roi);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: JPEG_QUALITY });
    const image = await blobToDataUrl(blob);

    self.postMessage({
      type: "frame",
      payload: {
        clientFrameId: frameId,
        capturedAt,
        width: TARGET_WIDTH,
        height: TARGET_HEIGHT,
        image,
        roi,
        quality,
        clientMetrics: {
          captureMs,
          workerMs: performance.now() - started,
          droppedFrames
        }
      }
    });
  } catch (error) {
    self.postMessage({ type: "error", error: error.message || "Worker frame processing failed." });
  }
};

function detectSkinWeightedRoi(imageData) {
  const { data, width, height } = imageData;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  let count = 0;

  for (let y = Math.floor(height * 0.12); y < Math.floor(height * 0.88); y += 2) {
    for (let x = Math.floor(width * 0.18); x < Math.floor(width * 0.82); x += 2) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);

      if (r > 55 && g > 35 && b > 20 && max - min > 12 && r > g * 0.9 && r > b * 1.1) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
        count += 1;
      }
    }
  }

  const facePresent = count > 80;
  const box = facePresent
    ? padBox({ x: minX, y: minY, width: maxX - minX, height: maxY - minY }, width, height)
    : {
        x: Math.floor(width * 0.3),
        y: Math.floor(height * 0.18),
        width: Math.floor(width * 0.4),
        height: Math.floor(height * 0.42)
      };

  return {
    ...box,
    mean: meanRgb(imageData, box),
    facePresent
  };
}

function measureQuality(imageData, roi) {
  const { data, width, height } = imageData;
  let lumaSum = 0;
  let lumaSq = 0;
  let edgeSum = 0;
  let motionSum = 0;
  let samples = 0;
  const currentLuma = new Float32Array(width * height);

  for (let y = 1; y < height - 1; y += 2) {
    for (let x = 1; x < width - 1; x += 2) {
      const i = (y * width + x) * 4;
      const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      currentLuma[y * width + x] = luma;
      lumaSum += luma;
      lumaSq += luma * luma;
      samples += 1;

      const right = ((y * width + x + 1) * 4);
      const down = (((y + 1) * width + x) * 4);
      edgeSum += Math.abs(data[i] - data[right]) + Math.abs(data[i] - data[down]);

      if (previousLuma) {
        motionSum += Math.abs(luma - previousLuma[y * width + x]);
      }
    }
  }

  const brightness = lumaSum / samples / 255;
  const contrast = Math.sqrt(lumaSq / samples - (lumaSum / samples) ** 2) / 64;
  const sharpness = Math.min(1, edgeSum / samples / 42);
  const motion = previousLuma ? Math.min(1, motionSum / samples / 45) : 0;
  previousLuma = currentLuma;

  const flags = [];
  if (!roi.facePresent) flags.push("NO_FACE");
  if (brightness < 0.22) flags.push("POOR_LIGHTING");
  if (motion > 0.42) flags.push("EXCESSIVE_MOTION");
  if (sharpness < 0.18) flags.push("LOW_SHARPNESS");

  const score = clamp(
    (roi.facePresent ? 0.34 : 0.08) +
      brightnessWindow(brightness) * 0.24 +
      Math.min(1, contrast) * 0.14 +
      sharpness * 0.14 +
      (1 - motion) * 0.14,
    0,
    1
  );

  return { brightness, motion, sharpness, facePresent: roi.facePresent, score, flags };
}

function meanRgb(imageData, box) {
  const { data, width } = imageData;
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;

  for (let y = box.y; y < box.y + box.height; y += 1) {
    for (let x = box.x; x < box.x + box.width; x += 1) {
      const i = (y * width + x) * 4;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      count += 1;
    }
  }

  return { r: r / count, g: g / count, b: b / count };
}

function padBox(box, width, height) {
  const padX = Math.floor(box.width * 0.1);
  const padY = Math.floor(box.height * 0.08);
  const x = clamp(Math.floor(box.x - padX), 0, width - 1);
  const y = clamp(Math.floor(box.y - padY), 0, height - 1);
  const right = clamp(Math.ceil(box.x + box.width + padX), x + 1, width);
  const bottom = clamp(Math.ceil(box.y + box.height + padY), y + 1, height);
  return { x, y, width: right - x, height: bottom - y };
}

function brightnessWindow(value) {
  if (value < 0.2 || value > 0.92) return 0.15;
  if (value < 0.34) return value / 0.34;
  if (value > 0.78) return (0.92 - value) / 0.14;
  return 1;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
