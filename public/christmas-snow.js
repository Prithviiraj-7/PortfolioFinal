const GRID_X = 32;
const GRID_Y = 18;
const GRID_SIZE = GRID_X * GRID_Y;
const SAMPLE = 2;
const MASK_SCALE = 2;
const MIN_SNOW_DEPTH = .4;
const SVG_NS = 'http://www.w3.org/2000/svg';
const BRUSH_RADIUS = 19;
const TAU = Math.PI * 2;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const between = (min, max) => min + Math.random() * (max - min);

const layers = [
  { share: .05, radius: [5, 9], alpha: .13, softness: 1, fall: [12, 20], sway: 10, wind: .3, settles: false },
  { share: .47, radius: [.7, 1.15], alpha: .55, softness: .45, fall: [20, 30], sway: 5, wind: .5, settles: true },
  { share: .35, radius: [1.15, 1.95], alpha: .75, softness: .38, fall: [36, 50], sway: 7, wind: .75, settles: true },
  { share: .13, radius: [2.1, 3.15], alpha: .76, softness: .45, fall: [52, 72], sway: 9, wind: 1, settles: true }
];

function createAirflow() {
  let horizontal = new Float32Array(GRID_SIZE);
  let vertical = new Float32Array(GRID_SIZE);
  let nextHorizontal = new Float32Array(GRID_SIZE);
  let nextVertical = new Float32Array(GRID_SIZE);
  const curl = new Float32Array(GRID_SIZE);
  const divergence = new Float32Array(GRID_SIZE);
  let pressure = new Float32Array(GRID_SIZE);
  let nextPressure = new Float32Array(GRID_SIZE);
  const left = new Uint16Array(GRID_SIZE);
  const right = new Uint16Array(GRID_SIZE);
  const above = new Uint16Array(GRID_SIZE);
  const below = new Uint16Array(GRID_SIZE);
  let moving = false;

  for (let y = 0; y < GRID_Y; y++) {
    for (let x = 0; x < GRID_X; x++) {
      const index = y * GRID_X + x;
      left[index] = y * GRID_X + Math.max(0, x - 1);
      right[index] = y * GRID_X + Math.min(GRID_X - 1, x + 1);
      above[index] = Math.max(0, y - 1) * GRID_X + x;
      below[index] = Math.min(GRID_Y - 1, y + 1) * GRID_X + x;
    }
  }

  function sample(field, x, y) {
    x = clamp(x, 0, GRID_X - 1);
    y = clamp(y, 0, GRID_Y - 1);
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = Math.min(x0 + 1, GRID_X - 1);
    const y1 = Math.min(y0 + 1, GRID_Y - 1);
    const dx = x - x0;
    const dy = y - y0;
    const top = field[y0 * GRID_X + x0] * (1 - dx) + field[y0 * GRID_X + x1] * dx;
    const bottom = field[y1 * GRID_X + x0] * (1 - dx) + field[y1 * GRID_X + x1] * dx;
    return top * (1 - dy) + bottom * dy;
  }

  function swapVelocity() {
    const previousHorizontal = horizontal;
    const previousVertical = vertical;
    horizontal = nextHorizontal;
    vertical = nextVertical;
    nextHorizontal = previousHorizontal;
    nextVertical = previousVertical;
  }

  function inject(x, y, velocityX, velocityY, width, height) {
    const cellWidth = width / GRID_X;
    const cellHeight = height / GRID_Y;
    const radius = 90;
    const firstX = clamp(Math.floor((x - radius) / cellWidth), 0, GRID_X - 1);
    const lastX = clamp(Math.floor((x + radius) / cellWidth), 0, GRID_X - 1);
    const firstY = clamp(Math.floor((y - radius) / cellHeight), 0, GRID_Y - 1);
    const lastY = clamp(Math.floor((y + radius) / cellHeight), 0, GRID_Y - 1);
    const targetX = velocityX * .5 / cellWidth;
    const targetY = velocityY * .5 / cellHeight;

    for (let row = firstY; row <= lastY; row++) {
      for (let column = firstX; column <= lastX; column++) {
        const dx = (column + .5) * cellWidth - x;
        const dy = (row + .5) * cellHeight - y;
        const influence = .6 * Math.exp(-(dx * dx + dy * dy) / 3200);
        const index = row * GRID_X + column;
        horizontal[index] += (targetX - horizontal[index]) * influence;
        vertical[index] += (targetY - vertical[index]) * influence;
      }
    }
    moving = true;
  }

  function step(dt, width, height) {
    if (!moving || dt <= 0) return;

    for (let row = 0; row < GRID_Y; row++) {
      for (let column = 0; column < GRID_X; column++) {
        const index = row * GRID_X + column;
        const x = column - horizontal[index] * dt;
        const y = row - vertical[index] * dt;
        nextHorizontal[index] = sample(horizontal, x, y);
        nextVertical[index] = sample(vertical, x, y);
      }
    }
    swapVelocity();

    for (let index = 0; index < GRID_SIZE; index++) {
      curl[index] = .5 * (vertical[right[index]] - vertical[left[index]] - horizontal[below[index]] + horizontal[above[index]]);
    }
    for (let index = 0; index < GRID_SIZE; index++) {
      const dx = .5 * (Math.abs(curl[right[index]]) - Math.abs(curl[left[index]]));
      const dy = .5 * (Math.abs(curl[below[index]]) - Math.abs(curl[above[index]]));
      const strength = 2.2 * curl[index] * dt / (Math.sqrt(dx * dx + dy * dy) + .00001);
      horizontal[index] += dy * strength;
      vertical[index] -= dx * strength;
    }

    const diffusion = Math.min(1, 1.5 * dt);
    for (let index = 0; index < GRID_SIZE; index++) {
      const neighboursX = (horizontal[left[index]] + horizontal[right[index]] + horizontal[above[index]] + horizontal[below[index]]) * .25;
      const neighboursY = (vertical[left[index]] + vertical[right[index]] + vertical[above[index]] + vertical[below[index]]) * .25;
      nextHorizontal[index] = horizontal[index] + (neighboursX - horizontal[index]) * diffusion;
      nextVertical[index] = vertical[index] + (neighboursY - vertical[index]) * diffusion;
    }
    swapVelocity();

    for (let index = 0; index < GRID_SIZE; index++) {
      divergence[index] = .5 * (horizontal[right[index]] - horizontal[left[index]] + vertical[below[index]] - vertical[above[index]]);
    }
    pressure.fill(0);
    for (let iteration = 0; iteration < 12; iteration++) {
      for (let index = 0; index < GRID_SIZE; index++) {
        nextPressure[index] = (pressure[left[index]] + pressure[right[index]] + pressure[above[index]] + pressure[below[index]] - divergence[index]) * .25;
      }
      const previousPressure = pressure;
      pressure = nextPressure;
      nextPressure = previousPressure;
    }

    const decay = Math.exp(-dt / 1.4);
    const cellWidth = width / GRID_X;
    const cellHeight = height / GRID_Y;
    let peak = 0;
    for (let index = 0; index < GRID_SIZE; index++) {
      horizontal[index] = (horizontal[index] - .5 * (pressure[right[index]] - pressure[left[index]])) * decay;
      vertical[index] = (vertical[index] - .5 * (pressure[below[index]] - pressure[above[index]])) * decay;
      peak = Math.max(peak, Math.abs(horizontal[index]) * cellWidth + Math.abs(vertical[index]) * cellHeight);
    }
    if (peak < 1) reset();
  }

  function at(x, y, width, height, output) {
    if (!moving) {
      output.x = output.y = 0;
      return;
    }
    const gx = x / width * GRID_X - .5;
    const gy = y / height * GRID_Y - .5;
    output.x = sample(horizontal, gx, gy) * width / GRID_X;
    output.y = sample(vertical, gx, gy) * height / GRID_Y;
  }

  function reset() {
    horizontal.fill(0);
    vertical.fill(0);
    moving = false;
  }

  return { inject, step, at, reset };
}

function createFlakeSprites() {
  return layers.map(layer => {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 48;
    const ctx = sprite.getContext('2d');
    const glow = ctx.createRadialGradient(24, 24, 0, 24, 24, 23);
    glow.addColorStop(0, `rgba(244,249,255,${layer.alpha})`);
    glow.addColorStop(Math.max(.05, 1 - layer.softness), `rgba(232,243,255,${layer.alpha * .93})`);
    glow.addColorStop(1, 'rgba(219,237,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 48, 48);
    return sprite;
  });
}

function chooseLayer() {
  let choice = Math.random();
  for (let index = 0; index < layers.length; index++) {
    choice -= layers[index].share;
    if (choice <= 0) return index;
  }
  return layers.length - 1;
}

function respawn(flake, width, height, initial = false) {
  const index = chooseLayer();
  const layer = layers[index];
  flake.layer = index;
  flake.radius = between(...layer.radius);
  flake.x = Math.random() * width;
  flake.y = initial ? Math.random() * height : -flake.radius * 2 - between(0, 18);
  flake.speed = between(...layer.fall);
  flake.vx = between(-4, 10);
  flake.vy = flake.speed;
  flake.phase = between(0, TAU);
  flake.frequency = between(.55, 1.35);
  flake.alpha = between(.78, 1);
}

function createHeadingProfiles(heading, box, previous) {
  const mask = document.createElement('canvas');
  const ctx = mask.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  const range = document.createRange();
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  const lines = new Map();

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.nodeValue.trim() || node.parentElement.closest('[aria-hidden="true"]')) continue;
    const style = getComputedStyle(node.parentElement);
    const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const spacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
    ctx.font = font;
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing;
    let offset = 0;
    for (const char of node.nodeValue) {
      range.setStart(node, offset);
      offset += char.length;
      range.setEnd(node, offset);
      if (!char.trim()) continue;
      const rect = range.getBoundingClientRect();
      if (rect.width < .1 || rect.height < 1) continue;
      const metrics = ctx.measureText(char);
      const ascent = metrics.fontBoundingBoxAscent ?? rect.height * .78;
      const descent = metrics.fontBoundingBoxDescent ?? rect.height - ascent;
      const x = rect.left - box.left;
      const baseline = rect.top + ascent + (rect.height - ascent - descent) * .5 - box.top;
      const key = Math.round(baseline / 3);
      if (!lines.has(key)) lines.set(key, { glyphs: [], left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity, size: parseFloat(style.fontSize) });
      const line = lines.get(key);
      line.glyphs.push({ char, x, baseline, font, spacing });
      line.left = Math.min(line.left, x - metrics.actualBoundingBoxLeft);
      line.right = Math.max(line.right, x + metrics.actualBoundingBoxRight);
      line.top = Math.min(line.top, baseline - metrics.actualBoundingBoxAscent);
      line.bottom = Math.max(line.bottom, baseline + metrics.actualBoundingBoxDescent);
    }
  }

  return [...lines.values()].sort((a, b) => a.top - b.top).map((line, index) => {
    const originX = Math.floor(line.left) - 1;
    const originY = Math.floor(line.top) - 1;
    const logicalWidth = Math.max(1, Math.ceil(line.right - originX) + 2);
    const logicalHeight = Math.max(1, Math.ceil(line.bottom - originY) + 2);
    mask.width = logicalWidth * MASK_SCALE;
    mask.height = logicalHeight * MASK_SCALE;
    ctx.setTransform(MASK_SCALE, 0, 0, MASK_SCALE, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    for (const glyph of line.glyphs) {
      ctx.font = glyph.font;
      if ('letterSpacing' in ctx) ctx.letterSpacing = glyph.spacing;
      ctx.fillText(glyph.char, glyph.x - originX, glyph.baseline - originY);
    }

    const { data } = ctx.getImageData(0, 0, mask.width, mask.height);
    const count = Math.ceil(logicalWidth / SAMPLE);
    const tops = new Float32Array(count).fill(NaN);
    const depths = new Float32Array(count);
    const maxDepth = clamp(line.size * .065, 1.7, 8.5);
    for (let i = 0; i < count; i++) {
      const x = Math.min(mask.width - 1, i * SAMPLE * MASK_SCALE);
      for (let y = 0; y < mask.height; y++) {
        if (data[(y * mask.width + x) * 4 + 3] < 128) continue;
        tops[i] = originY + y / MASK_SCALE;
        break;
      }
    }

    const old = previous[index];
    const threshold = 1.8;
    const silhouette = tops.slice();
    for (let i = 0; i < count; i++) {
      if (!Number.isFinite(silhouette[i])) continue;
      const leftSlope = i > 0 ? Math.abs(silhouette[i] - silhouette[i - 1]) : Infinity;
      const rightSlope = i + 1 < count ? Math.abs(silhouette[i + 1] - silhouette[i]) : Infinity;
      if (!(leftSlope <= threshold || rightSlope <= threshold)) tops[i] = NaN;
    }

    for (let start = 0; start < count;) {
      if (!Number.isFinite(tops[start])) { start++; continue; }
      let end = start;
      while (end + 1 < count && Math.abs(tops[end + 1] - tops[end]) <= threshold) end++;
      if (start === end) {
        tops[start] = NaN;
      } else {
        for (let i = start; i <= end; i++) {
          const oldIndex = old ? Math.round(i / Math.max(1, count - 1) * (old.depths.length - 1)) : -1;
          if (old && Number.isFinite(old.tops[oldIndex])) {
            depths[i] = Math.min(maxDepth, old.depths[oldIndex]);
          }
        }
      }
      start = end + 1;
    }

    return { left: originX, right: originX + (count - 1) * SAMPLE, tops, depths, maxDepth, threshold };
  });
}

function buildPilePaths(record) {
  const paths = [];
  const format = value => Number(value.toFixed(2));
  for (const profile of record.profiles) {
    const { left, tops, depths, threshold } = profile;
    const xAt = index => left + index * SAMPLE;
    const yAt = index => tops[index] - depths[index];
    for (let start = 0; start < tops.length;) {
      if (!Number.isFinite(tops[start]) || depths[start] < MIN_SNOW_DEPTH) {
        start++;
        continue;
      }
      let end = start;
      while (end + 1 < tops.length && depths[end + 1] >= MIN_SNOW_DEPTH && Math.abs(tops[end + 1] - tops[end]) <= threshold) end++;
      const x0 = xAt(start);
      const x1 = xAt(end);
      const base0 = tops[start] + .6;
      const base1 = tops[end] + .6;
      const overhang = Math.min(2.1, .45 + depths[start] * .24);
      const endOverhang = Math.min(2.1, .45 + depths[end] * .24);
      let path = `M${format(x0 - overhang)} ${format(base0)} Q${format(x0 - overhang)} ${format(yAt(start))} ${format(x0)} ${format(yAt(start))}`;
      for (let i = start; i < end; i++) {
        const middleX = (xAt(i) + xAt(i + 1)) * .5;
        const middleY = (yAt(i) + yAt(i + 1)) * .5;
        path += ` Q${format(xAt(i))} ${format(yAt(i))} ${format(middleX)} ${format(middleY)}`;
      }
      path += ` Q${format(x1)} ${format(yAt(end))} ${format(x1)} ${format(yAt(end))} Q${format(x1 + endOverhang)} ${format(yAt(end))} ${format(x1 + endOverhang)} ${format(base1)}`;
      for (let i = end; i >= start; i--) path += ` L${format(xAt(i))} ${format(tops[i] + .6)}`;
      paths.push(path + ' Z');
      start = end + 1;
    }
  }
  while (record.paths.length < paths.length) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('fill', `url(#${record.gradientId})`);
    path.setAttribute('stroke', 'none');
    record.pile.append(path);
    record.paths.push(path);
  }
  while (record.paths.length > paths.length) record.paths.pop().remove();
  paths.forEach((data, index) => {
    if (record.paths[index].getAttribute('d') !== data) record.paths[index].setAttribute('d', data);
  });
  record.hasSnow = paths.length > 0;
  record.dirty = false;
}

function createPile(record, index) {
  const element = record.element;
  record.originalPosition = element.style.position;
  record.originalIsolation = element.style.isolation;
  if (getComputedStyle(element).position === 'static') element.style.position = 'relative';
  element.style.isolation = 'isolate';

  const pile = document.createElementNS(SVG_NS, 'svg');
  pile.setAttribute('aria-hidden', 'true');
  pile.setAttribute('focusable', 'false');
  pile.setAttribute('data-christmas-pile', '');
  pile.setAttribute('preserveAspectRatio', 'none');
  pile.setAttribute('hidden', '');
  pile.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:-1;stroke:none;fill:none;';

  const defs = document.createElementNS(SVG_NS, 'defs');
  const gradient = document.createElementNS(SVG_NS, 'linearGradient');
  const gradientId = `christmas-pile-${index}`;
  gradient.id = gradientId;
  gradient.setAttribute('x1', '0');
  gradient.setAttribute('y1', '0');
  gradient.setAttribute('x2', '0');
  gradient.setAttribute('y2', '1');
  for (const [offset, color] of [['0', '#ffffff'], ['.55', '#f9fcff'], ['.82', '#e3f1fc'], ['1', '#9fbedb']]) {
    const stop = document.createElementNS(SVG_NS, 'stop');
    stop.setAttribute('offset', offset);
    stop.setAttribute('stop-color', color);
    gradient.append(stop);
  }
  defs.append(gradient);
  pile.append(defs);
  element.append(pile);
  record.pile = pile;
  record.gradientId = gradientId;
  record.paths = [];
}

export function createChristmasSnow() {
  if (document.getElementById('christmas-snow')) return;
  const canvas = document.createElement('canvas');
  canvas.id = 'christmas-snow';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;pointer-events:none;z-index:2;';
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;
  document.body.append(canvas);

  const controller = new AbortController();
  const passive = { passive: true, signal: controller.signal };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const airflow = createAirflow();
  const sprites = createFlakeSprites();
  const flakes = [];
  const looseSnow = Array.from({ length: 110 }, () => ({ life: 0 }));
  const windSample = { x: 0, y: 0 };
  const headingRecords = [...document.querySelectorAll('main h1, main h2, main h3')].map((element, index) => ({
    element, index, sticky: element.id === 'hero-title', active: false, ready: false, dirty: true, hasSnow: false, profiles: [], timer: 0, x: 0, y: 0, baseY: 0, width: 0, height: 0, alpha: 1, pile: null
  }));
  const recordsByElement = new Map(headingRecords.map(record => [record.element, record]));
  const visibleHeadings = [];
  const hero = document.querySelector('.hero');
  const stage = hero?.querySelector('.hero-stage');
  const center = hero?.querySelector('.hero-center');
  let width = 1;
  let height = 1;
  let pixelRatio = 1;
  let heroTop = 0;
  let heroRange = 1;
  let frameId = 0;
  let lastTime = 0;
  let elapsed = 0;
  let resizeTimer = 0;
  let lastScrollAt = -Infinity;
  let fontsReady = document.fonts.status === 'loaded';
  let running = false;
  let pointer = null;
  let brushIndex = 0;
  let destroyed = false;

  function resize() {
    const nextWidth = Math.max(1, document.documentElement.clientWidth);
    const nextHeight = Math.max(1, innerHeight);
    const ratio = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(1_800_000 / (nextWidth * nextHeight)));
    if (nextWidth === width && nextHeight === height && ratio === pixelRatio && flakes.length) return false;
    const widthChanged = nextWidth !== width;
    const scaleX = nextWidth / width;
    const scaleY = nextHeight / height;
    for (const flake of flakes) { flake.x *= scaleX; flake.y *= scaleY; }
    width = nextWidth;
    height = nextHeight;
    pixelRatio = ratio;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const compact = width < 740;
    const count = clamp(Math.round(width * height / 3600), 65, compact ? 155 : 500);
    while (flakes.length < count) {
      const flake = {};
      respawn(flake, width, height, true);
      flakes.push(flake);
    }
    flakes.length = count;
    airflow.reset();
    pointer = null;
    return widthChanged;
  }

  function measureHero() {
    if (!hero || !stage) return;
    heroTop = hero.getBoundingClientRect().top + scrollY;
    heroRange = Math.max(1, hero.offsetHeight - stage.offsetHeight);
  }

  function prepareHeading(record) {
    clearTimeout(record.timer);
    if (!record.active || !running) return;
    if (!fontsReady || performance.now() - lastScrollAt < 120 || record.element.hasAttribute('data-reveal-pending') || record.element.getAnimations({ subtree: true }).some(animation => animation.playState === 'running')) {
      record.ready = false;
      record.timer = setTimeout(() => prepareHeading(record), 230);
      return;
    }
    const box = record.element.getBoundingClientRect();
    if (box.width < 8 || box.height < 2) return;
    const lift = parseFloat(center?.style.translate.split(' ')[1]) || 0;
    record.x = box.left;
    record.baseY = record.sticky && stage ? box.top - stage.getBoundingClientRect().top - lift : box.top + scrollY;
    if (!record.profiles.length || Math.abs(record.width - box.width) > .5 || Math.abs(record.height - box.height) > .5) {
      record.profiles = createHeadingProfiles(record.element, box, record.profiles);
      record.width = box.width;
      record.height = box.height;
      record.dirty = true;
    }
    record.ready = record.profiles.length > 0;
    if (record.ready) {
      if (!record.pile) createPile(record, record.index);
      record.pile.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
      if (record.dirty) buildPilePaths(record);
      record.pile.removeAttribute('hidden');
    }
  }

  function clearHeadingSnow(record) {
    for (const profile of record.profiles) profile.depths.fill(0);
    record.hasSnow = false;
    record.dirty = true;
  }

  function scheduleHeading(record, delay = 170, hidePile = true) {
    clearTimeout(record.timer);
    record.ready = false;
    if (hidePile) record.pile?.setAttribute('hidden', '');
    if (record.active && running) record.timer = setTimeout(() => prepareHeading(record), delay);
  }

  function refreshLayout() {
    const widthChanged = resize();
    measureHero();
    for (const record of headingRecords) {
      if (!record.active) continue;
      if (running && !widthChanged && record.ready && !record.element.hasAttribute('data-reveal-pending')) record.pile?.removeAttribute('hidden');
      scheduleHeading(record, 170, widthChanged || !running);
    }
  }

  function scheduleLayout() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(refreshLayout, 140);
  }

  function positionHeadings() {
    const scroll = scrollY;
    const progress = clamp((scroll - heroTop) / heroRange, 0, 1);
    const stickyY = Math.max(0, heroTop - scroll) + Math.min(0, heroTop + heroRange - scroll) - progress * height * .19;
    visibleHeadings.length = 0;
    for (const record of headingRecords) {
      if (!record.active || !record.ready) continue;
      record.y = record.baseY + (record.sticky ? stickyY : -scroll);
      record.alpha = record.sticky ? 1 - progress * .89 : 1;
      visibleHeadings.push(record);
    }
  }

  function land(flake, previousY) {
    if (flake.vy <= 0 || !layers[flake.layer].settles) return false;
    for (const record of visibleHeadings) {
      if (record.alpha < .4 || flake.y + flake.radius < record.y - 12 || previousY > record.y + record.height + 12) continue;
      const relativeX = flake.x - record.x;
      for (const profile of record.profiles) {
        if (relativeX < profile.left || relativeX > profile.right) continue;
        const index = Math.round((relativeX - profile.left) / SAMPLE);
        const surfaceY = record.y + profile.tops[index] - profile.depths[index];
        if (!Number.isFinite(surfaceY) || previousY + flake.radius > surfaceY || flake.y + flake.radius < surfaceY || Math.random() > .94) continue;
        const spread = Math.max(1, Math.ceil(flake.radius * 1.4 / SAMPLE));
        let deposited = false;
        for (let column = Math.max(0, index - spread); column <= Math.min(profile.depths.length - 1, index + spread); column++) {
          if (!Number.isFinite(profile.tops[column]) || Math.abs(profile.tops[column] - profile.tops[index]) > profile.threshold) continue;
          const distance = (column - index) / spread;
          const amount = flake.radius * .78 * Math.exp(-distance * distance * 2.6);
          const depth = Math.min(profile.maxDepth, profile.depths[column] + amount);
          if (depth > profile.depths[column]) {
            profile.depths[column] = depth;
            deposited = true;
          }
        }
        if (deposited) record.dirty = true;
        flake.y = surfaceY - flake.radius;
        return true;
      }
    }
    return false;
  }

  function paintFlake(flake, alpha = flake.alpha) {
    const size = flake.radius * 2;
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprites[flake.layer], flake.x - flake.radius, flake.y - flake.radius, size, size);
  }

  function updateFlakes(dt) {
    const breeze = 18 * (.6 * Math.sin(elapsed * .13) + .4 * Math.sin(elapsed * .37 + 1.3) + .3);
    const response = 1 - Math.exp(-dt / .4);
    for (const flake of flakes) {
      const layer = layers[flake.layer];
      airflow.at(flake.x, flake.y, width, height, windSample);
      const targetX = (breeze + windSample.x) * layer.wind + Math.cos(elapsed * flake.frequency + flake.phase) * layer.sway;
      const targetY = flake.speed + windSample.y * layer.wind;
      flake.vx += (targetX - flake.vx) * response;
      flake.vy += (targetY - flake.vy) * response;
      const previousY = flake.y;
      flake.x += flake.vx * dt;
      flake.y += flake.vy * dt;
      const margin = flake.radius * 2;
      if (flake.x < -margin) flake.x += width + margin * 2;
      if (flake.x > width + margin) flake.x -= width + margin * 2;
      if (flake.y > height + margin || flake.y < -height * .5) {
        respawn(flake, width, height);
        continue;
      }
      if (land(flake, previousY)) {
        paintFlake(flake);
        respawn(flake, width, height);
        continue;
      }
      paintFlake(flake);
    }
  }

  function loosen(x, y, vx, vy) {
    const flake = looseSnow[brushIndex++ % looseSnow.length];
    flake.layer = Math.random() < .65 ? 2 : 3;
    flake.radius = between(.8, 1.9);
    flake.x = x + between(-2, 2);
    flake.y = y;
    flake.vx = clamp(vx * .23 + between(-32, 32), -190, 190);
    flake.vy = -between(50, 105) - Math.min(55, Math.abs(vy) * .06);
    flake.life = flake.duration = between(.8, 1.65);
    flake.alpha = 1;
  }

  function brush(from, to, vx, vy) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const lengthSquared = dx * dx + dy * dy;
    if (lengthSquared < .75) return;
    const minX = Math.min(from.x, to.x) - BRUSH_RADIUS;
    const maxX = Math.max(from.x, to.x) + BRUSH_RADIUS;
    const minY = Math.min(from.y, to.y) - BRUSH_RADIUS;
    const maxY = Math.max(from.y, to.y) + BRUSH_RADIUS;
    let emitted = 0;
    for (const record of visibleHeadings) {
      if (!record.hasSnow) continue;
      for (const profile of record.profiles) {
        const first = Math.max(0, Math.floor((minX - record.x - profile.left) / SAMPLE));
        const last = Math.min(profile.depths.length - 1, Math.ceil((maxX - record.x - profile.left) / SAMPLE));
        for (let index = first; index <= last; index++) {
          const depth = profile.depths[index];
          if (depth < .38) continue;
          const x = record.x + profile.left + index * SAMPLE;
          const y = record.y + profile.tops[index] - depth * .5;
          if (!Number.isFinite(y) || y < minY || y > maxY) continue;
          const t = clamp(((x - from.x) * dx + (y - from.y) * dy) / lengthSquared, 0, 1);
          const distance = Math.hypot(x - from.x - dx * t, y - from.y - dy * t);
          if (distance >= BRUSH_RADIUS) continue;
          const removed = depth * .9 * (1 - distance / BRUSH_RADIUS);
          profile.depths[index] = Math.max(0, depth - removed);
          record.dirty = true;
          if (removed > .4 && emitted < 16 && Math.random() < .65) {
            loosen(x, y, vx, vy);
            emitted++;
          }
        }
      }
    }
  }

  function updateLooseSnow(dt) {
    const drag = Math.exp(-dt * 1.3);
    const settle = 1 - Math.exp(-dt * 2.1);
    for (const flake of looseSnow) {
      if (flake.life <= 0) continue;
      flake.life -= dt;
      if (flake.life <= 0) continue;
      flake.vx *= drag;
      flake.vy += (48 - flake.vy) * settle;
      airflow.at(flake.x, flake.y, width, height, windSample);
      flake.x += (flake.vx + windSample.x * .35) * dt;
      flake.y += (flake.vy + windSample.y * .35) * dt;
      paintFlake(flake, Math.min(1, flake.life / .38));
    }
  }

  function paintPiles() {
    for (const record of visibleHeadings) {
      if (record.dirty) buildPilePaths(record);
    }
  }

  function render(now) {
    frameId = 0;
    if (!running) return;
    if (lastTime && now - lastTime < 1000 / 60 - 2) {
      frameId = requestAnimationFrame(render);
      return;
    }
    const dt = lastTime ? Math.min(.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    elapsed += dt;
    airflow.step(dt, width, height);
    positionHeadings();
    ctx.clearRect(0, 0, width, height);
    updateFlakes(dt);
    paintPiles();
    updateLooseSnow(dt);
    ctx.globalAlpha = 1;
    frameId = requestAnimationFrame(render);
  }

  function move(clientX, clientY, time) {
    if (!running) return;
    const next = { x: clientX, y: clientY, time };
    if (pointer) {
      const dt = Math.max(.008, (time - pointer.time) / 1000);
      let vx = (next.x - pointer.x) / dt;
      let vy = (next.y - pointer.y) / dt;
      const speed = Math.hypot(vx, vy);
      if (speed > 1500) { vx *= 1500 / speed; vy *= 1500 / speed; }
      if (speed > 1) airflow.inject(next.x, next.y, vx, vy, width, height);
      brush(pointer, next, vx, vy);
    }
    pointer = next;
  }

  function resetPointer() { pointer = null; }

  function stop() {
    running = false;
    cancelAnimationFrame(frameId);
    frameId = lastTime = 0;
    pointer = null;
    canvas.hidden = true;
    for (const record of headingRecords) {
      clearTimeout(record.timer);
      record.pile?.setAttribute('hidden', '');
    }
  }

  function syncRunning() {
    if (destroyed) return;
    const allowed = !reduced.matches && !document.hidden && !document.body.classList.contains('drawer-open');
    if (!allowed) { stop(); return; }
    if (running) return;
    running = true;
    canvas.hidden = false;
    refreshLayout();
    frameId = requestAnimationFrame(render);
  }

  const headingObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const record = recordsByElement.get(entry.target);
      if (record.active === entry.isIntersecting) continue;
      if (!entry.isIntersecting) clearHeadingSnow(record);
      record.active = entry.isIntersecting;
      scheduleHeading(record);
    }
  }, { rootMargin: '90px' });
  const revealObserver = new MutationObserver(entries => {
    for (const entry of entries) {
      const record = recordsByElement.get(entry.target);
      if (record.element.hasAttribute('data-reveal-pending')) clearHeadingSnow(record);
      scheduleHeading(record);
    }
  });
  for (const record of headingRecords) {
    headingObserver.observe(record.element);
    revealObserver.observe(record.element, { attributes: true, attributeFilter: ['data-reveal-pending'] });
  }
  const layoutObserver = new ResizeObserver(scheduleLayout);
  layoutObserver.observe(document.body);
  const drawerObserver = new MutationObserver(syncRunning);
  drawerObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });

  window.addEventListener('resize', scheduleLayout, passive);
  window.addEventListener('scroll', () => { lastScrollAt = performance.now(); }, passive);
  window.addEventListener('pointermove', event => { if (event.pointerType !== 'touch') move(event.clientX, event.clientY, performance.now()); }, passive);
  document.documentElement.addEventListener('pointerleave', resetPointer, passive);
  window.addEventListener('blur', resetPointer, passive);
  window.addEventListener('touchstart', event => { resetPointer(); const touch = event.touches[0]; if (touch) move(touch.clientX, touch.clientY, performance.now()); }, passive);
  window.addEventListener('touchmove', event => { const touch = event.touches[0]; if (touch) move(touch.clientX, touch.clientY, performance.now()); }, passive);
  window.addEventListener('touchend', resetPointer, passive);
  window.addEventListener('touchcancel', resetPointer, passive);
  document.addEventListener('visibilitychange', syncRunning, passive);
  reduced.addEventListener('change', syncRunning, { signal: controller.signal });
  document.fonts.ready.then(() => {
    fontsReady = true;
    if (!destroyed) scheduleLayout();
  });

  function destroy() {
    destroyed = true;
    stop();
    clearTimeout(resizeTimer);
    controller.abort();
    headingObserver.disconnect();
    revealObserver.disconnect();
    layoutObserver.disconnect();
    drawerObserver.disconnect();
    for (const record of headingRecords) {
      if (!record.pile) continue;
      record.pile.remove();
      record.element.style.position = record.originalPosition;
      record.element.style.isolation = record.originalIsolation;
    }
    canvas.remove();
  }

  window.addEventListener('pagehide', event => { if (event.persisted) stop(); else destroy(); }, { signal: controller.signal });
  window.addEventListener('pageshow', syncRunning, { signal: controller.signal });
  syncRunning();
  return destroy;
}

createChristmasSnow();
