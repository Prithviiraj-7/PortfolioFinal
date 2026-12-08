const SPACING = 4;
const CAPACITY = 52;
const LIFETIME = 370;

function smoothEdge(ctx, points) {
  for (let index = 1; index < points.length - 1; index++) {
    const point = points[index];
    const next = points[index + 1];
    ctx.quadraticCurveTo(point.x, point.y, (point.x + next.x) * .5, (point.y + next.y) * .5);
  }
  const end = points[points.length - 1];
  ctx.lineTo(end.x, end.y);
}

function paintRibbon(ctx, samples, width, offset, color) {
  const edge = (side) => samples.map(({ x, y, nx, ny, energy }) => {
    const distance = energy * (offset + width * side);
    return { x: x + nx * distance, y: y + ny * distance };
  });
  const first = edge(1);
  const second = edge(-1).reverse();
  ctx.beginPath();
  ctx.moveTo(first[0].x, first[0].y);
  smoothEdge(ctx, first);
  ctx.lineTo(second[0].x, second[0].y);
  smoothEdge(ctx, second);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function makeGlint() {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 48;
  const ctx = sprite.getContext('2d');
  const light = ctx.createRadialGradient(24, 24, 0, 24, 24, 24);
  light.addColorStop(0, '#d6eaff');
  light.addColorStop(.12, '#8dbaff');
  light.addColorStop(.30, '#477fffac');
  light.addColorStop(.56, '#2155ed32');
  light.addColorStop(1, '#073dff00');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 48, 48);
  return sprite;
}

export function createCursorTrail(canvas, requestFrame) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { setMotion() {}, move() {}, tick() { return false; }, invalidateSize() {} };
  const finePointer = matchMedia('(any-hover: hover) and (any-pointer: fine)');
  const glint = makeGlint();
  const history = new Array(CAPACITY);
  let allowed = false;
  let needsSize = true;
  let pending = null;
  let lastPaint = 0;
  let next = 0;
  let count = 0;
  let remainder = 0;
  let sparkSteps = 5;
  let previous = null;
  let dirty = null;

  function clear() {
    if (!dirty) return;
    ctx.clearRect(dirty.x, dirty.y, dirty.width, dirty.height);
    dirty = null;
  }

  function resize() {
    const screenArea = Math.max(1, canvas.clientWidth * canvas.clientHeight);
    const ratio = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(1_500_000 / screenArea));
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    dirty = null;
    needsSize = false;
  }

  function add(x, y, time) {
    let spark = 0;
    if (--sparkSteps <= 0) {
      const side = Math.random() < .5 ? -1 : 1;
      spark = side * (5 + Math.random() * 11);
      sparkSteps = 4 + Math.floor(Math.random() * 4);
    }
    history[next] = { x, y, time, spark };
    next = (next + 1) % CAPACITY;
    count = Math.min(CAPACITY, count + 1);
  }

  function paint(now) {
    clear();
    while (count && now - history[(next - count + CAPACITY) % CAPACITY].time >= LIFETIME) count--;
    if (!count) {
      canvas.classList.remove('trail-live');
      return false;
    }
    if (!canvas.classList.contains('trail-live')) canvas.classList.add('trail-live');
    const points = Array.from({ length: count }, (_, index) => history[(next - count + index + CAPACITY) % CAPACITY]);
    const head = points.at(-1);
    const fade = Math.max(0, Math.min(1, 1 - (now - head.time) / LIFETIME));
    const samples = points.map((point, index) => {
      const before = points[Math.max(0, index - 1)];
      const after = points[Math.min(points.length - 1, index + 1)];
      const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
      const life = Math.max(0, Math.min(1, 1 - (now - point.time) / LIFETIME));
      return {
        ...point,
        life,
        nx: (before.y - after.y) / length,
        ny: (after.x - before.x) / length,
        energy: (index / Math.max(1, count - 1)) ** .72 * life ** .8,
      };
    });
    const xs = points.map(({ x }) => x), ys = points.map(({ y }) => y);
    const margin = 32;
    const left = Math.min(...xs), top = Math.min(...ys);
    dirty = { x: left - margin, y: top - margin, width: Math.max(...xs) - left + margin * 2, height: Math.max(...ys) - top + margin * 2 };

    if (samples.length > 1) {
      ctx.globalAlpha = fade * .12;
      paintRibbon(ctx, samples, 5.4, 0, '#275bf1');
      ctx.globalAlpha = fade * .26;
      paintRibbon(ctx, samples, 3.25, 0, '#2c5ef7');
      ctx.globalAlpha = fade * .49;
      paintRibbon(ctx, samples, 1.18, 0, '#427cff');
      ctx.globalAlpha = fade * .34;
      paintRibbon(ctx, samples, .40, -.31, '#95bfff');
    }
    for (const { x, y, nx, ny, life, spark } of samples) {
      if (!spark || nx === 0 && ny === 0) continue;
      const drift = (1 - life) ** .58;
      const px = x + nx * spark * (.21 + drift);
      const py = y + ny * spark * (.21 + drift) - drift * 5;
      const size = (7 + Math.abs(spark) * .55) * (.66 + life * .34);
      ctx.globalAlpha = life ** 1.65 * .82;
      ctx.drawImage(glint, px - size * .5, py - size * .5, size, size);
      ctx.strokeStyle = '#8fb9ff';
      ctx.lineWidth = .65;
      ctx.globalAlpha = life ** 2 * .54;
      ctx.beginPath();
      ctx.moveTo(px - ny * 2, py + nx * 2);
      ctx.lineTo(px + ny * 1.2, py - nx * 1.2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return true;
  }

  function sample({ x, y, time }) {
    const length = previous ? Math.hypot(x - previous.x, y - previous.y) : 0;
    if (!previous || length > 350 || time - previous.time >= LIFETIME) {
      if (previous) count = 0;
      remainder = 0;
      add(x, y, time);
    } else if (length) {
      for (let distance = SPACING - remainder; distance <= length; distance += SPACING) {
        const u = distance / length;
        add(previous.x + u * (x - previous.x), previous.y + u * (y - previous.y), time);
      }
      remainder = (remainder + length) % SPACING;
    }
    previous = { x, y, time };
  }

  function reset() {
    count = remainder = lastPaint = 0;
    pending = previous = null;
    clear();
    canvas.classList.remove('trail-live');
  }

  function update() {
    canvas.hidden = !allowed || !finePointer.matches;
    if (canvas.hidden) reset();
    else {
      needsSize = true;
      requestFrame();
    }
  }

  window.addEventListener('blur', reset);
  document.documentElement.addEventListener('pointerleave', () => { pending = previous = null; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
  finePointer.addEventListener('change', update);
  return {
    move(event) {
      if (canvas.hidden || event.pointerType !== 'mouse') return;
      pending = { x: event.clientX, y: event.clientY, time: performance.now() };
      requestFrame();
    },
    tick(now) {
      if (canvas.hidden) return false;
      if (needsSize) resize();
      if (pending) {
        sample(pending);
        pending = null;
      }
      if (!count && !dirty) return false;
      if (lastPaint && now - lastPaint < 1000 / 120 - 1) return true;
      lastPaint = now;
      return paint(now);
    },
    invalidateSize() {
      needsSize = true;
    },
    setMotion(enabled) {
      allowed = enabled;
      update();
    },
  };
}
