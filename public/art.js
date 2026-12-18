const TAU = Math.PI * 2;
const random = (seed) => {
  const n = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return n - Math.floor(n);
};

const stars = Array.from({ length: 178 }, (_, index) => ({
  x: random(index * 3), y: random(index * 3 + 1), z: random(index * 3 + 2),
}));
for (const star of stars) {
  star.speed = .004 + star.z * .01;
  star.color = `rgba(119,162,255,${.08 + star.z ** 2 * .64})`;
  star.size = .45 + star.z ** 3 * 1.65;
}
const tiles = Array.from({ length: 126 }, (_, i) => ({
  x: i % 14 - 6.5, z: Math.floor(i / 14) - 4, power: random(i + 947),
})).sort((a, b) => b.z - a.z || b.x - a.x);
const portalSamples = Array.from({ length: 115 }, (_, index) => {
  const angle = index / 114 * TAU;
  const shape = 1 + .10 * Math.cos(4 * angle + .32);
  return [shape * Math.cos(angle), shape * Math.sin(angle), Math.sin(7 * angle), Math.cos(7 * angle)];
});
const portalPoints = new Float32Array(portalSamples.length * 2);
const horizonSamples = Array.from({ length: 94 }, (_, step) => {
  const angle = Math.PI + step / 93 * Math.PI;
  return [Math.cos(angle), Math.sin(angle), Math.sin(3 * angle), Math.cos(3 * angle)];
});
let glowTexture;

function path(ctx, points, { color, width = 1, fill, close = false } = {}) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  if (close) ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function glow(ctx, x, y, radius, strength) {
  if (!glowTexture) {
    glowTexture = typeof document === 'undefined' ? new OffscreenCanvas(256, 256) : document.createElement('canvas');
    glowTexture.width = glowTexture.height = 256;
    const texture = glowTexture.getContext('2d');
    const light = texture.createRadialGradient(128, 128, 0, 128, 128, 128);
    light.addColorStop(0, '#255bff');
    light.addColorStop(.28, 'rgba(17,54,223,.7)');
    light.addColorStop(1, 'rgba(0,21,162,0)');
    texture.fillStyle = light;
    texture.fillRect(0, 0, 256, 256);
  }
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * strength;
  ctx.drawImage(glowTexture, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = alpha;
}

function lightPacket(ctx, points, start, length) {
  const streak = points.slice(start, start + length);
  const [ax, ay] = streak[0];
  const [bx, by] = streak.at(-1);
  const gradient = ctx.createLinearGradient(ax, ay, bx, by);
  gradient.addColorStop(0, '#356bff00');
  gradient.addColorStop(.70, '#5289ff96');
  gradient.addColorStop(1, '#c7dcffe8');
  path(ctx, streak, { color: '#3c73ff33', width: 4 });
  path(ctx, streak, { color: gradient, width: 1.6 });
}

function dust(ctx, width, height, time, depth = 0) {
  for (const star of stars) {
    const phase = (star.y + time * star.speed + depth * .5) % 1;
    const x = (.5 + (star.x - .5) * (1 + depth * .52)) * width;
    const y = (1 - phase) * height;
    ctx.fillStyle = star.color;
    const size = star.size;
    ctx.fillRect(x, y, size, size * (1 + depth * 5));
  }
}

function strokePortal(ctx, start, end, color, width) {
  ctx.beginPath();
  ctx.moveTo(portalPoints[start * 2], portalPoints[start * 2 + 1]);
  for (let point = start + 1; point < end; point++) {
    ctx.lineTo(portalPoints[point * 2], portalPoints[point * 2 + 1]);
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function portal({ ctx, width, height, time, progress, x, y }) {
  const mobile = width < 670;
  const size = Math.min(width * (mobile ? 1 : .68), height * .91);
  const cx = width * .51 + x * size * .12;
  const cy = height * .47 + y * size * .10;
  const zoom = 1 + progress * 1.23;
  dust(ctx, width, height, time, progress);
  glow(ctx, cx + size * .30, cy - size * .15, size * .90, .43);
  glow(ctx, cx - size * .21, cy + size * .28, size * .72, .39);

  const horizon = cy + size * (mobile ? .46 : .33);
  for (let row = 0; row < 14; row++) {
    const ratio = row / 13;
    const pos = horizon + ratio ** 2.6 * height * .51;
    path(ctx, [[0, pos], [width, pos]], { color: `rgba(62,108,255,${.05 + ratio * .19})` });
  }
  ctx.beginPath();
  for (let col = -14; col <= 14; col++) {
    ctx.moveTo(cx + col * 7, horizon);
    ctx.lineTo(cx + col * width * .105, height);
  }
  ctx.strokeStyle = 'rgba(61,109,255,.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const turn = -.29 + x * .17 + progress * .30 + Math.sin(time * .45) * .045;
  for (let layer = 0; layer < 45; layer++) {
    const fraction = layer / 44;
    const swell = .41 + fraction * .41;
    const ray = (time * .29 + fraction * 4.1) % TAU;
    const angle = turn + fraction * .14;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const phase = time - fraction * 6;
    const sinPhase = Math.sin(phase), cosPhase = Math.cos(phase);
    const ringX = cx + (fraction - .5) * size * (.19 + progress * .20);
    const ringY = cy + (fraction - .5) * size * .02;
    const flicker = .55 + .45 * Math.sin(fraction * 12 + time * .88) ** 2;
    const a = size * swell * .85 * zoom;
    const b = size * swell * (mobile ? .77 : .57) * zoom;
    for (let i = 0; i < portalSamples.length; i++) {
      const [shapeX, shapeY, waveSin, waveCos] = portalSamples[i];
      const ripple = 1 + .035 * (waveSin * cosPhase + waveCos * sinPhase);
      const px = shapeX * a * ripple;
      const py = shapeY * b * ripple;
      portalPoints[i * 2] = ringX + px * cos - py * sin;
      portalPoints[i * 2 + 1] = ringY + px * sin + py * cos;
    }
    const edge = ctx.createLinearGradient(ringX - a, ringY + b, ringX + a, ringY - b);
    edge.addColorStop(0, '#2852f5');
    edge.addColorStop(.27, '#071140');
    edge.addColorStop(.49, '#3877ff');
    edge.addColorStop(.69, '#0a216d');
    edge.addColorStop(.87, '#689bff');
    edge.addColorStop(1, '#1737ae');
    ctx.globalAlpha = (.13 + fraction * .22) * flicker;
    strokePortal(ctx, 0, portalSamples.length, edge, layer % 7 === 0 ? 1.5 : .68);
    const start = Math.floor(ray / TAU * 97);
    if (layer % 3 === 0) {
      ctx.globalAlpha = .66 - fraction * .24;
      strokePortal(ctx, start, start + 11, '#4b8aff', layer % 9 === 0 ? 2.4 : 1.15);
    }
  }
  ctx.restore();
}

function camera(width, height, progress, x, y, angle = .20) {
  const mobile = width < 750;
  const unit = Math.min(width * (mobile ? .155 : .082), height * (mobile ? .125 : .135));
  const cx = width * (mobile ? .55 : .72) + x * unit * .4;
  const cy = height * (mobile ? .32 : .43) + y * unit * .3;
  const rx = -.24 + y * .12 + progress * .13;
  const ry = angle + x * .16 - progress * .24;
  const sinX = Math.sin(rx), cosX = Math.cos(rx), sinY = Math.sin(ry), cosY = Math.cos(ry);
  function into(x, y, z, point) {
    const x2 = x * cosY - z * sinY;
    const z2 = x * sinY + z * cosY;
    const y2 = y * cosX - z2 * sinX;
    const z3 = y * sinX + z2 * cosX;
    const factor = 12 / (12 + z3);
    point[0] = cx + x2 * unit * factor;
    point[1] = cy - y2 * unit * factor;
    return point;
  }
  const project = ([x, y, z]) => into(x, y, z, []);
  project.into = into;
  return project;
}

function sceneBase(frame, strength = .32) {
  const { ctx, width, height, time, progress } = frame;
  dust(ctx, width, height, time * .65);
  glow(ctx, width * (width < 750 ? .53 : .72), height * .42, Math.min(width * .85, height * .76), strength + progress * .07);
}

const bridgeSamples = Array.from({ length: 135 }, (_, index) => {
  const a = index / 134 * TAU;
  return { x: Math.cos(2 * a), y: Math.sin(2 * a) * .84, cos: Math.cos(3 * a), sin: Math.sin(3 * a) };
});
const bridgePoints = bridgeSamples.map(() => [0, 0]);

function bridge(frame) {
  const { ctx, width, height, progress, time, x, y } = frame;
  sceneBase(frame, .49);
  const project = camera(width, height, progress, x, y, .24 + Math.sin(time * .28) * .12);
  for (let row = 0; row < 25; row++) {
    const offset = row / 25 * TAU;
    const phase = offset + time * .27;
    const cos = Math.cos(phase), sin = Math.sin(phase);
    const amplitude = .83 + .40 * Math.cos(offset);
    const depth = .44 * Math.sin(offset);
    const points = bridgePoints;
    for (let i = 0; i < points.length; i++) {
      const sample = bridgeSamples[i];
      const radius = 2.18 + amplitude * (sample.cos * cos - sample.sin * sin);
      const z = .95 * (sample.sin * cos + sample.cos * sin) + depth;
      project.into(radius * sample.x, radius * sample.y, z, points[i]);
    }
    path(ctx, points, {
      color: row % 5 === 0 ? '#7ca7ffbc' : 'rgba(49,113,255,.36)',
      width: row % 5 === 0 ? 1.38 : .76,
    });
    if (row % 7 === 0) {
      const start = Math.floor((time * 18 + row * 13) % 119);
      lightPacket(ctx, points, start, 16);
    }
    for (let dot = 0; dot < 3; dot++) {
      const pos = Math.floor((row * 9 + dot * 31 + time * (4 + row % 5)) % points.length);
      const [px, py] = points[pos];
      ctx.fillStyle = row % 5 === 0 ? '#bfd7ff' : '#618dff';
      ctx.fillRect(px, py, row % 5 === 0 ? 2.2 : .9, row % 5 === 0 ? 2.2 : .9);
    }
  }
}

function rect(project, x, y, z, w, h) {
  return [[x,y,z], [x+w,y,z], [x+w,y+h,z], [x,y+h,z]].map(project);
}

function shop(frame) {
  const { ctx, width, height, progress, time, x, y } = frame;
  sceneBase(frame, .42);
  const project = camera(width, height, progress, x, y, -.46 + Math.sin(time * .31) * .15);
  for (let depth = 4; depth >= 0; depth--) {
    const lift = Math.sin(time * .85 - depth * .49) * .12;
    const left = -2.7 + depth * .25;
    const low = -1.76 + depth * .28 + lift;
    const z = depth * (.57 + progress * .65);
    const pane = rect(project, left, low, z, 5.3, 3.24);
    const surface = ctx.createLinearGradient(0, pane[2][1], 0, pane[0][1]);
    surface.addColorStop(0, depth === 0 ? '#174ac493' : '#10368066');
    surface.addColorStop(1, '#01071c80');
    path(ctx, pane, { fill: surface, color: depth === 0 ? '#80aaff' : '#3b71e392', close: true, width: 1.1 });
    path(ctx, [[left,low+2.64,z],[left+5.3,low+2.64,z]].map(project), { color: '#6895ff9d' });
    for (let i = 0; i < 3; i++) {
      const px = left + .37 + i * 1.58;
      const accent = .46 + .30 * Math.sin(time * 1.2 - i * .9);
      path(ctx, rect(project, px, low + .65, z, 1.35, 1.59), { color: `rgba(94,148,255,${accent})`, fill: '#346aff43', close: true });
      path(ctx, [[px,low+.41,z],[px+.88,low+.41,z]].map(project), { color: '#70a0ffb0', width: 1.5 });
      if (depth !== 0) continue;
      path(ctx, rect(project, px + .36, low + 1.09, z, .62, .62), { color: '#669aff', fill: '#83aeff43', close: true });
    }
  }
}

function tracker(frame) {
  const { ctx, width, height, progress, time, x, y } = frame;
  sceneBase(frame, .38);
  const project = camera(width, height, progress, x, y, .43 + Math.sin(time * .37) * .14);
  const spacing = width < 750 ? .56 : .64;
  const points = Array.from({ length: 4 }, () => [0, 0]);
  const side = [points[3], points[2], [0, 0], [0, 0]];
  for (const tile of tiles) {
    const tx = tile.x * spacing, tz = tile.z * .65;
    const wave = Math.sin(tile.x * .7 + tile.z * .8 - time * 2.30 - progress * 5);
    const ty = -tile.z * .31 + wave * (.16 + progress * .30);
    const a = .27, b = .28;
    project.into(tx-a, ty, tz+b, points[0]);
    project.into(tx+a, ty, tz+b, points[1]);
    project.into(tx+a, ty, tz-b, points[2]);
    project.into(tx-a, ty, tz-b, points[3]);
    project.into(tx+a, ty-.14, tz-b, side[2]);
    project.into(tx-a, ty-.14, tz-b, side[3]);
    path(ctx, side, { fill: '#0c1f58', color: '#122f77', close: true });
    const level = .12 + tile.power ** 2 * .62 + Math.max(0, wave) * .17;
    path(ctx, points, { color: `rgba(102,158,255,${level})`, fill: `rgba(44,100,255,${level})`, close: true });
  }
}

function beam(ctx, project, x, h, z, size, index) {
  const top = [[x,h,z],[x+size,h,z],[x+size,h,z+size],[x,h,z+size]].map(project);
  const right = [[x+size,-1.75,z],[x+size,-1.75,z+size],[x+size,h,z+size],[x+size,h,z]].map(project);
  const front = rect(project, x, -1.75, z, size, h + 1.75);
  const light = ctx.createLinearGradient(0, top[0][1], 0, front[0][1]);
  light.addColorStop(0, index % 3 === 0 ? '#4080ff' : '#204eb5');
  light.addColorStop(1, '#091a46');
  path(ctx, right, { fill: '#102c6a', color: '#2551a5', close: true });
  path(ctx, front, { fill: light, color: '#588dffa9', close: true });
  path(ctx, top, { fill: '#6196ffd9', color: '#acc6ff', close: true });
}

function finance(frame) {
  const { ctx, width, height, progress, time, x, y } = frame;
  sceneBase(frame, .43);
  const project = camera(width, height, progress, x, y, -.31 + Math.sin(time * .3) * .12);
  for (let row = 5; row >= 0; row--) {
    for (let col = 0; col < 11; col++) {
      const px = (col - 5) * .62, z = row * .73 - 1.3;
      const trend = col * .235 + row * .085;
      const variance = random(45 + col * 7 + row) * 1.24;
      const rise = .78 + Math.sin(time * 1.08 - col * .46 + row * .31) * .17 + progress * .25;
      const height = -1.58 + (trend + variance) * rise;
      beam(ctx, project, px, height, z, .37, row + col);
    }
  }
}

function drawPulses(ctx, width, height, time, pulses) {
  if (!time) pulses.length = 0;
  while (pulses.length && time - pulses[0].start >= 1.25) pulses.shift();
  for (const { px, py, start } of pulses) {
    const phase = Math.max(0, (time - start) / 1.25);
    const size = 10 + phase * 105;
    ctx.beginPath();
    ctx.ellipse(px * width, py * height, size, size * .6, 0, 0, TAU);
    ctx.strokeStyle = `rgba(103,153,255,${.45 * (1 - phase) ** 2})`;
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }
}

function horizon({ ctx, width, height, progress, time, x, pulses }) {
  dust(ctx, width, height, time);
  const cx = width * (.50 + x * .03);
  const cy = height * .84;
  const size = Math.min(width * .54, height * .87);
  glow(ctx, cx, cy, size * 1.65, .48);
  for (let i = 0; i < 39; i++) {
    const phase = i / 39;
    const radius = size * (.75 + phase * 1.12);
    const rise = .17 + phase * .27 + progress * .07;
    const offset = phase * 4 + time;
    const co = Math.cos(offset), si = Math.sin(offset);
    const points = horizonSamples.map(([cos, sin, waveSin, waveCos]) => {
      const ripple = (waveSin * co + waveCos * si) * size * .027;
      return [cx + cos * radius, cy + sin * radius * rise + ripple];
    });
    path(ctx, points, { color: i % 5 === 0 ? '#4878e963' : '#3664d836', width: i % 5 === 0 ? 1.2 : .7 });
    if (i % 9 === 4) {
      const start = Math.floor((time * 12 + i * 7) % 80);
      lightPacket(ctx, points, start, 14);
    }
  }
  if (pulses) drawPulses(ctx, width, height, time, pulses);
}

const webLayers = ['database', 'ai', 'api', 'interface'];

function stackProjection(width, height, time, x, y) {
  const yaw = -.56 + Math.sin(time * .4) * .13 + x * .19;
  const pitch = .55 + y * .08;
  const sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch), cosPitch = Math.cos(pitch);
  const scale = Math.min(width * .135, height * .195);
  return ([x, y, z]) => {
    const side = x * cosYaw - z * sinYaw;
    const depth = x * sinYaw + z * cosYaw;
    const lift = y * cosPitch - depth * sinPitch;
    const distance = 12 / (12 + y * sinPitch + depth * cosPitch);
    return [width * .51 + side * scale * distance, height * .50 - lift * scale * distance];
  };
}

function stackArtwork(ctx, project, index, time, level) {
  const trace = (points, color, width = .85) => path(ctx, points.map(project), { color, width });
  const plate = (x, z, width, depth, fill, color = '#6498ff6b') => path(ctx,
    [[x, z], [x + width, z], [x + width, z + depth], [x, z + depth]].map(project), { color, fill, close: true });

  if (index === 3) {
    plate(-2.12, -1.11, 4.24, 2.22, '#07174dd0', '#719effa6');
    trace([[-2.12, .63], [2.12, .63]], '#5e91ff9e');
    for (let i = 0; i < 3; i++) {
      const x = -1.90 + i * 1.27;
      const pulse = .33 + .21 * Math.sin(time * 2 - i * .7) + level * .21;
      plate(x, -.85, 1.02, 1.20, `rgba(57,110,255,${pulse})`);
      plate(x + .12, -.23, .78, .43, '#6597ff5c');
      trace([[x + .14, -.48], [x + .77, -.48]], '#a4c0ffb8', 1.25);
      plate(-1.91 + i * .14, .79, .052, .10, i === 0 ? '#c9ddff' : '#5c91ff');
    }
    return;
  }

  if (index === 2) {
    for (const direction of [-1, 1]) {
      for (let row = 0; row < 3; row++) {
        const z = -.92 + row * .91;
        const route = [[2.32 * direction, z], [1.59 * direction, z], [1.14 * direction, z * .59], [.58 * direction, z * .59]];
        trace(route, '#6998ffb0', 1.12);
        const motion = (time * .62 + row * .18 + (direction > 0 ? .24 : 0)) % 1 * 3;
        const step = Math.floor(motion);
        const a = route[step], b = route[step + 1];
        const t = motion - step;
        const [px, py] = project([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        ctx.fillStyle = '#b4d0ff';
        ctx.fillRect(px - 1, py - 1, 2.2, 2.2);
      }
    }
    plate(-.59, -.71, 1.18, 1.42, '#17398bdc', '#91b6ff');
    plate(-.43, -.55, .86, 1.10, '#4280ff58', '#75aaffd0');
    trace([[-.23, -.23], [0, .29], [.23, -.23]], '#c4d9ff', 1.55);
    trace([[-.13, 0], [.13, 0]], '#c4d9ff', 1.2);
    return;
  }

  if (index === 1) {
    const columns = [
      { x: -1.65, zs: [-.78, 0, .78] },
      { x: 0, zs: [-.96, -.32, .32, .96] },
      { x: 1.65, zs: [-.56, .56] },
    ];
    for (let c = 0; c < columns.length - 1; c++) {
      const a = columns[c], b = columns[c + 1];
      for (let i = 0; i < a.zs.length; i++) {
        for (let j = 0; j < b.zs.length; j++) {
          const pulse = .25 + .45 * Math.max(0, Math.sin(time * 2.1 - c * 1.1 - i * .6 + j * .5));
          trace([[a.x, a.zs[i]], [b.x, b.zs[j]]], `rgba(111,161,255,${.22 + pulse * (.32 + level * .45)})`, .95 + level * .35);
          if ((i + j) % 2 === 0 && time) {
            const t = (time * .72 + i * .23 + j * .17 + c * .35) % 1;
            const [px, py] = project([a.x + (b.x - a.x) * t, a.zs[i] + (b.zs[j] - a.zs[i]) * t]);
            ctx.fillStyle = level > .3 ? '#dcebff' : '#96bdff';
            ctx.fillRect(px - 1.2, py - 1.2, 2.4, 2.4);
          }
        }
      }
    }
    for (const [cIdx, col] of columns.entries()) {
      for (const [nIdx, z] of col.zs.entries()) {
        const glowAmt = .38 + .28 * Math.sin(time * 2.4 + cIdx + nIdx) + level * .3;
        plate(col.x - .16, z - .16, .32, .32, `rgba(74,132,255,${glowAmt})`, level > .25 ? '#c6deff' : '#79a7ff');
      }
    }
    return;
  }

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 9; col++) {
      const sweep = Math.max(0, Math.sin(time * 2.3 - col * .65 + row * .47));
      const alpha = .21 + sweep ** 4 * (.32 + level * .32);
      plate(-2.03 + col * .46, -.78 + row * .60, .31, .35, `rgba(81,137,255,${alpha})`, '#6495ff61');
    }
  }
}

function stackScene({ ctx, width, height, time, progress, x, y, layer, stackLevels }) {
  dust(ctx, width, height, time * .52);
  glow(ctx, width * .53, height * .54, Math.min(width * .65, height * .89), .28);
  const project = stackProjection(width, height, time, x, y);
  const spacing = .80 + progress * .43;
  const gap = spacing * .68;
  const floor = -1.5 * gap - .48;
  const left = -2.48, right = 2.48, near = -1.43, far = 1.43;
  for (let x = -4; x <= 4; x += .5) {
    path(ctx, [[x, floor, -2.7], [x, floor, 2.7]].map(project), { color: '#4a78ee24' });
  }
  for (let z = -2.5; z <= 2.5; z += .5) {
    path(ctx, [[-4, floor, z], [4, floor, z]].map(project), { color: '#4a78ee24' });
  }

  const joints = [[left, near], [right, near], [left, far], [right, far]];
  for (const [index, [x, z]] of joints.entries()) {
    path(ctx, [[x, -1.5 * gap - .09, z], [x, 1.5 * gap + .08, z]].map(project), { color: '#5488ff7d' });
    const shift = (time * .54 + index * .24) % 1;
    const [px, py] = project([x, 1.5 * gap * (2 * shift - 1), z]);
    ctx.fillStyle = '#97baff';
    ctx.fillRect(px - 1, py - 1, 2, 2);
  }

  for (const [index, name] of webLayers.entries()) {
    const target = Number(layer === name);
    stackLevels[index] += (target - stackLevels[index]) * (time ? .18 : 1);
    const level = stackLevels[index];
    const lift = (index - 1.5) * gap + Math.sin(time * 1.27 + index * 1.21) * .055 + level * .072;
    const low = lift - (.085 + level * .028);
    const slide = level * (index % 2 === 1 ? -.30 : .24);
    const projectPlate = ([x, y, z]) => project([x + slide, y, z - level * .16]);
    const top = [[left, lift, near], [right, lift, near], [right, lift, far], [left, lift, far]].map(projectPlate);
    const front = [[left, low, near], [right, low, near], [right, lift, near], [left, lift, near]].map(projectPlate);
    const side = [[right, low, near], [right, low, far], [right, lift, far], [right, lift, near]].map(projectPlate);
    const light = ctx.createLinearGradient(...top[3], ...top[1]);
    light.addColorStop(0, `rgba(40,88,218,${.43 + level * .29})`);
    light.addColorStop(.57, '#102a68e3');
    light.addColorStop(1, `rgba(32,70,192,${.51 + level * .29})`);
    const edge = `rgba(139,178,255,${.42 + level * .55})`;
    path(ctx, side, { fill: '#0b1848', color: '#3e6fbd91', close: true });
    path(ctx, front, { fill: '#122b68', color: '#4779cba6', close: true });
    if (level > .04) path(ctx, top, { color: `rgba(76,126,255,${level * .22})`, width: 6, close: true });
    path(ctx, top, { fill: light, color: edge, width: 1 + level * .42, close: true });
    stackArtwork(ctx, ([x, z]) => projectPlate([x, lift + .008, z]), index, time, level);
    for (const [x, z] of joints) {
      const [px, py] = projectPlate([x, lift, z]);
      ctx.fillStyle = edge;
      ctx.fillRect(px - 1.25, py - 1.25, 2.5, 2.5);
    }
  }
}

const signalBands = [-1, 1, 0].map(side => ({
  side,
  samples: Array.from({ length: 43 }, (_, step) => {
    const t = step / 42;
    let curve = .65 + .14 * Math.cos(t * 4.6 - .6) - t * .12;
    if (side < 0) curve = .50 + .29 * Math.sin(t * 2.4 + .2) - .26 * t;
    if (side > 0) curve = .24 + .42 * t - .16 * Math.sin(t * Math.PI);
    return { x: side > 0 ? 1.12 - t * 1.16 : -.12 + t * 1.16, curve, phase: t * 3.3 + side };
  }),
}));
const signalPoints = Array.from({ length: 43 }, () => [0, 0]);
const signalDrift = new Float64Array(43);

function signals({ ctx, width, height, time, progress, x, y, pulses }) {
  const compact = width < 600;
  const radius = Math.min(width * .65, height * .9);
  glow(ctx, width * (.62 + Math.sin(time * .36) * .16), height * (.47 + Math.cos(time * .32) * .11), radius, .20);
  glow(ctx, width * (.20 + Math.cos(time * .29) * .09), height * (.79 + Math.sin(time * .51) * .07), radius * .79, .14);
  const density = Math.min(stars.length, Math.max(compact ? 75 : 110, Math.round(width * height / 5200)));
  for (let i = 0; i < density; i++) {
    const star = stars[i];
    const px = (star.x + time * (.003 + star.z * .007)) % 1 * width;
    const py = (star.y + time * .008) % 1 * height + Math.sin(time * .76 + star.z * TAU) * 6;
    const glimmer = .48 + .52 * (.5 + .5 * Math.sin(time * (1 + star.z * 1.34) + star.x * 18)) ** 2;
    const alpha = (.13 + star.z ** 2 * .48) * glimmer;
    const size = .65 + star.z ** 4 * 1.86;
    ctx.fillStyle = `rgba(129,170,255,${alpha})`;
    ctx.fillRect(px, py, size, size + (star.z > .86 ? 3.5 : 0));
  }

  for (const { side, samples } of signalBands) {
    for (let i = 0; i < samples.length; i++) signalDrift[i] = Math.sin(samples[i].phase + time * .52);
    const lineCount = side === 0 ? (compact ? 3 : 5) : (compact ? 7 : 12);
    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, side < 0 ? '#487cff81' : '#274b9a13');
    gradient.addColorStop(.49, side === 0 ? '#427af03f' : '#497cf050');
    gradient.addColorStop(1, side > 0 ? '#487cff81' : '#274b9a13');
    for (let line = 0; line < lineCount; line++) {
      const spread = (line - (lineCount - 1) * .5) * (compact ? 7 : 12);
      const points = signalPoints;
      for (let i = 0; i < samples.length; i++) {
        points[i][0] = samples[i].x * width + x * 13;
        points[i][1] = samples[i].curve * height + spread + signalDrift[i] * (15 + line * .55) + y * 17 + (progress - .5) * 31;
      }
      path(ctx, points, { color: gradient, width: line % 4 === 0 ? 1.05 : .65 });
      if (line % 3 !== 1 || !time) continue;
      const offset = (time * (7.2 + line * .17) + line * 6 + side * 3) % 34;
      const start = Math.floor(offset);
      const phase = offset - start;
      const streak = points.slice(start, start + 8).map(([ax, ay], i) => {
        const [bx, by] = points[start + i + 1];
        return [ax + (bx - ax) * phase, ay + (by - ay) * phase];
      });
      const [ax, ay] = streak[0];
      const [bx, by] = streak.at(-1);
      const shimmer = ctx.createLinearGradient(ax, ay, bx, by);
      shimmer.addColorStop(0, '#507fff00');
      shimmer.addColorStop(.8, '#6394ffd1');
      shimmer.addColorStop(1, '#c2d7ffc6');
      ctx.globalAlpha = .24;
      path(ctx, streak, { color: shimmer, width: 4.4 });
      ctx.globalAlpha = 1;
      path(ctx, streak, { color: shimmer, width: 1.55 });
      ctx.fillStyle = '#b7d3ffd1';
      ctx.fillRect(bx - .9, by - .9, 1.8, 1.8);
    }
  }

  drawPulses(ctx, width, height, time, pulses);
}

const scenes = { portal, bridge, shop, tracker, finance, horizon, stack: stackScene, signals };

export function createPainter(name) {
  const drawScene = scenes[name];
  const stackLevels = name === 'stack' ? [0, 0, 0, 1] : undefined;
  return (ctx, frame) => {
    ctx.clearRect(0, 0, frame.width, frame.height);
    drawScene({ ...frame, ctx, stackLevels });
  };
}

let worker;
let workerUnavailable = false;
let sceneId = 0;
const receivers = new Map();

function stopWorker() {
  workerUnavailable = true;
  worker?.terminate();
  worker = null;
  for (const receive of receivers.values()) receive(null);
}

function artworkWorker() {
  if (worker || workerUnavailable) return worker;
  if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function' ||
      typeof OffscreenCanvas.prototype.transferToImageBitmap !== 'function') {
    workerUnavailable = true;
    return null;
  }
  try {
    worker = new Worker(new URL('./art-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => receivers.get(data.id)(data.bitmap);
    worker.onerror = stopWorker;
    worker.onmessageerror = stopWorker;
  } catch {
    stopWorker();
  }
  return worker;
}

export function createScene(canvas, onResize, requestFrame) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const name = canvas.dataset.scene;
  const id = sceneId++;
  const paint = createPainter(name);
  const pulses = name === 'signals' || name === 'horizon' ? [] : undefined;
  let latest, inFlight, readyBitmap;
  let width = 0, height = 0, ratio = 1;

  function submit(frame) {
    latest = frame;
    const renderer = artworkWorker();
    if (!renderer) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      paint(ctx, frame);
    } else if (!inFlight) {
      inFlight = frame;
      renderer.postMessage({ id, name, frame, ratio, pixelsX: canvas.width, pixelsY: canvas.height });
    }
  }

  receivers.set(id, bitmap => {
    const finished = inFlight;
    inFlight = null;
    readyBitmap?.close();
    readyBitmap = null;
    if (document.hidden) {
      bitmap?.close();
      return;
    }
    readyBitmap = bitmap;
    if (bitmap) requestFrame();
    if (latest && (!bitmap || latest !== finished)) submit(latest);
  });

  const observer = new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    height = entry.contentRect.height;
    const compactScreen = innerWidth <= 740;
    const pixelBudget = compactScreen ? 420_000 : 1_050_000;
    ratio = Math.min(devicePixelRatio || 1, compactScreen ? 1.2 : 1.28, Math.sqrt(pixelBudget / Math.max(1, width * height)));
    const pixelsX = Math.round(width * ratio), pixelsY = Math.round(height * ratio);
    if (canvas.width !== pixelsX) canvas.width = pixelsX;
    if (canvas.height !== pixelsY) canvas.height = pixelsY;
    onResize();
  });
  observer.observe(canvas);
  return {
    element: canvas,
    present(visible) {
      if (!readyBitmap) return;
      if (visible && readyBitmap.width === canvas.width && readyBitmap.height === canvas.height) {
        ctx.globalCompositeOperation = 'copy';
        ctx.drawImage(readyBitmap, 0, 0);
      }
      readyBitmap.close();
      readyBitmap = null;
    },
    pulse(px, py, start) {
      if (!pulses) return;
      if (pulses.length === 4) pulses.shift();
      pulses.push({ px, py, start });
    },
    draw(time = 0, progress = 0, x = 0, y = 0) {
      if (!canvas.width || !canvas.height || !width || !height) return;
      submit({ width, height, time, progress, x, y, layer: canvas.dataset.layer, pulses });
    },
  };
}
