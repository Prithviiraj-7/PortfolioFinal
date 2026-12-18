import { createPainter } from './art.js';

const surfaces = new Map();

self.onmessage = ({ data }) => {
  const { id, name, frame, ratio, pixelsX, pixelsY } = data;
  if (!surfaces.has(id)) {
    const canvas = new OffscreenCanvas(pixelsX, pixelsY);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    surfaces.set(id, { canvas, ctx, paint: createPainter(name) });
  }
  const { canvas, ctx, paint } = surfaces.get(id);
  if (canvas.width !== pixelsX) canvas.width = pixelsX;
  if (canvas.height !== pixelsY) canvas.height = pixelsY;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  paint(ctx, frame);
  const bitmap = canvas.transferToImageBitmap();
  self.postMessage({ id, bitmap }, [bitmap]);
};
