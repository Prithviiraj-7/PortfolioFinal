import { createTextLandings } from './companion-landings.js';

import { createDialogue } from './companion-dialogue.js';
import { createCompanionActions } from './companion-actions.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const gravity = 1350;

export function createCompanion(redraw, scrollPage) {
  const button = document.querySelector('.companion');
  const figure = button.querySelector('.companion-figure');
  const target = document.querySelector('.companion-target');
  const ripple = button.querySelector('.companion-ripple');
  const dialogue = createDialogue(button, display);
  const landings = createTextLandings(button);
  const { layout, update } = landings;
  const chapters = [...document.querySelectorAll('article.chapter')];
  let chapterBounds = [];
  async function decodeSheet(name) {
    const image = new Image();
    image.src = new URL(name, import.meta.url).href;
    await image.decode();
  }

  let prepared = false;
  const ready = Promise.allSettled([
    decodeSheet('./hoodie-mascot.webp'),
    decodeSheet('./hoodie-gestures.webp'),
    document.fonts.load('700 1em "Space Grotesk"'),
  ]).then(([base, gestures]) => {
    prepared = base.status === 'fulfilled';
    button.toggleAttribute('data-gestures-ready', gestures.status === 'fulfilled');
  });

  let state = 'new';
  let motion = true;
  let support;
  let fraction = .075;
  let gesture;
  let x = 0, y = 0, vx = 0, vy = 0;
  let airtime = 0;
  let quietPoseUntil = 0;
  let hasInteracted = false;
  let crossedName = false;
  let previousScroll = 0;
  let chargeTimer;
  let keyboardHeld = false;
  let manualFlight = '';
  let greetOnLanding = false;
  let flourish;
  let impact;
  let pendingTap;
  let throwOrigin;
  let travel;
  let edgeDirection = 0;
  let dragNeedsPaint = false;
  const actions = createCompanionActions(button,
    () => state === 'rest' && !gesture && !keyboardHeld && !pendingTap && support,
    dialogue.hintHighFive);

  function projectHere() {
    const line = scrollY + (layout.header + layout.height) / 2;
    return support?.closest('article.chapter')?.id ?? chapterBounds.find(p => p.top <= line && line < p.bottom)?.id;
  }

  function display() {
    button.style.transform = `translate3d(${(x - layout.half).toFixed(2)}px, ${(y - layout.body).toFixed(2)}px, 0)`;
    if (button.dataset.state !== state) button.dataset.state = state;
    const greeting = support?.closest('#hero-title, #contact-title');
    const posed = (state !== 'rest' && state !== 'held') || performance.now() < quietPoseUntil;
    const pose = posed ? 'jump' : greeting ? 'wave' : 'stand';
    if (button.dataset.pose !== pose) button.dataset.pose = pose;
    if (button.hidden) button.hidden = false;
    const landing = gesture?.dragged && dropTarget();
    if (landing) target.style.transform = `translate3d(${x - 17}px, ${landing.y - 4}px, 0)`;
    target.hidden = !landing;
    dialogue.place(x, y, layout, state === 'gliding' || state === 'waiting');
  }

  function land(platform, atX) {
    const underCanopy = state === 'gliding';
    state = 'rest';
    support = platform.element;
    x = clamp(atX, platform.left, platform.right);
    fraction = (x - platform.left) / (platform.right - platform.left || 1);
    y = platform.y;
    vx = vy = 0;
    const title = support.closest('.chapter h3');
    const trick = manualFlight === 'throw' && title && throwOrigin && title.closest('.chapter').id !== throwOrigin;
    if (manualFlight) {
      if (motion) {
        impact?.cancel();
        impact = ripple.animate([
          { transform: 'scale(.45)', opacity: .9 },
          { transform: 'scale(1.85, 1.4)', opacity: 0 },
        ], { duration: 360, easing: 'ease-out' });
      }
      if (motion && !trick) {
        flourish?.cancel();
        flourish = figure.animate([
          { transform: 'scale(1.12, .85)' },
          { transform: 'scale(.98, 1.03)', offset: .58 },
          { transform: 'none' },
        ], { duration: 230, easing: 'ease-out' });
      }
      if (trick) {
        actions.bow();
        dialogue.show('We’ve arrived!');
      } else if (manualFlight === 'throw') dialogue.show(underCanopy ? 'Safe landing!' : 'Made it!', 1250);
      else if (manualFlight === 'drop') dialogue.show('Right on the spot.', 1250);
      manualFlight = '';
    }
    throwOrigin = null;
    if (greetOnLanding) {
      greetOnLanding = false;
      dialogue.greet(support);
    }
    if (!trick && button.dataset.action !== 'five') actions.idle();
    dialogue.queueIntro();
  }

  function nearest(fromX, fromY, preferBelow) {
    let choice;
    let best = Infinity;
    for (const p of layout.visible) {
      const dx = fromX - clamp(fromX, p.left, p.right);
      const dy = p.y - fromY;
      const cost = Math.hypot(dx, dy * .82) + (preferBelow && dy < -2 ? layout.width + layout.height : 0);
      if (cost < best) { choice = p; best = cost; }
    }
    return choice;
  }

  function dropTarget() {
    let closest;
    for (const platform of layout.visible) {
      if (x < platform.left || x > platform.right || platform.y < y || platform.y - y > 125) continue;
      if (!closest || platform.y < closest.y) closest = platform;
    }
    return closest;
  }

  function launch(horizontal, vertical) {
    if (motion && state === 'rest' && !manualFlight) dialogue.fly('fall');
    impact?.cancel();
    actions.stop();
    support = null;
    airtime = 0;
    vx = horizontal;
    vy = vertical;
    state = 'falling';
    redraw();
  }

  function settleQuietly() {
    const p = nearest(x, y, false);
    if (p) land(p, x);
    else { state = 'waiting'; support = null; }
  }

  function measure(scroll, maxScroll) {
    if (!prepared) return;
    const previousWidth = layout.width;
    const previousHeight = layout.height;
    landings.measure(scroll);
    layout.maxScroll = maxScroll;
    if (previousWidth && previousWidth !== layout.width) cancelTravel();
    if (layout.height !== previousHeight && ['falling', 'gliding', 'waiting'].includes(state)) {
      y = clamp(y, layout.header + layout.body, layout.height - 4);
    }
    chapterBounds = chapters.map(chapter => {
      const rect = chapter.getBoundingClientRect();
      return { id: chapter.id, top: rect.top + scroll, bottom: rect.bottom + scroll };
    });
  }

  function position(scroll, progress, fullMotion) {
    if (!prepared || !layout.width) return;
    const firstPosition = state === 'new';
    update(scroll, progress);
    const readingLine = scroll + (layout.header + layout.height) / 2;
    if (motion && !fullMotion) {
      flourish?.cancel();
      impact?.cancel();
    }
    const delta = scroll - previousScroll;
    const motionChanged = motion !== fullMotion;
    motion = fullMotion;
    if (travel) return;
    dialogue.setProject(chapterBounds.find(p => p.top <= readingLine && readingLine < p.bottom)?.id);
    if (delta || motionChanged) {
      cancelTap(true);
      if (state === 'rest') actions.idle();
      else actions.stop();
    }
    previousScroll = scroll;
    if (progress === 0) crossedName = false;
    if (state === 'new') {
      const first = layout.visible.find(p => p.sticky) ?? nearest(layout.width * .35, layout.height * .4, false);
      if (first) land(first, first.left + (first.right - first.left) * .07);
      else { x = layout.width * .5; y = layout.height * .34; launch(0, 0); }
    } else if (state === 'rest') {
      const platform = layout.visible.find(p => p.element === support && x >= p.left - 1 && x <= p.right + 1)
        ?? layout.visible.find(p => p.element === support);
      if (platform) {
        x = platform.left + (platform.right - platform.left) * fraction;
        y = platform.y;
      }
      const nextBelow = platform && delta > 0 && y < layout.height * .27 && layout.visible.some(p => p.y > y + layout.body);
      const crossName = platform?.sticky && !hasInteracted && !crossedName && motion && delta > 0 && progress > .1 && progress < .55;
      if (crossName) {
        const last = layout.visible.findLast(p => p.sticky);
        crossedName = true;
        launch((last.left + (last.right - last.left) * .45 - x) / .68, -460);
      } else if (!platform || nextBelow) {
        y = clamp(y + 3, layout.header + layout.body + 4, layout.height - 12);
        launch(0, 25);
      }
    }
    x = clamp(x, layout.half, layout.width - layout.half);
    if (state === 'held') y = clamp(y, layout.header + layout.body, layout.height - 3);
    if (!motion && state !== 'held' && state !== 'rest') settleQuietly();
    display();
    if (firstPosition) dialogue.hintHighFive();
  }

  function directLanding() {
    return layout.visible.some(p => {
      const distance = p.y - y;
      if (distance < 0) return false;
      const seconds = (Math.sqrt(vy * vy + 2 * gravity * distance) - vy) / gravity;
      const projected = x + vx * seconds;
      return projected >= p.left - 2 && projected <= p.right + 2;
    });
  }

  function fall(dt) {
    const oldY = y;
    const oldX = x;
    x += vx * dt;
    y += vy * dt + .5 * gravity * dt * dt;
    vy += gravity * dt;
    if (x < layout.half || x > layout.width - layout.half) {
      x = clamp(x, layout.half, layout.width - layout.half);
      vx *= -.42;
    }
    if (y < layout.header + layout.body && vy < 0) {
      y = layout.header + layout.body;
      vy = 0;
    }
    if (y <= oldY) return;
    let hit;
    let contactX;
    for (const p of layout.visible) {
      if (p.y < oldY - .01 || p.y > y || (hit && hit.y <= p.y)) continue;
      const crossing = oldX + (x - oldX) * clamp((p.y - oldY) / (y - oldY), 0, 1);
      if (crossing < p.left - 2 || crossing > p.right + 2) continue;
      hit = p;
      contactX = crossing;
    }
    if (hit) land(hit, contactX);
    else if ((airtime > .14 && !directLanding()) || y > layout.height - 8) {
      y = Math.min(y, layout.height - 4);
      state = 'gliding';
      dialogue.react('I can see everything from here!');
    }
  }

  function glide(dt) {
    const p = nearest(x + vx * .08, y, true);
    const targetX = p ? clamp(x, p.left, p.right) : layout.width * .62;
    const dx = targetX - x;
    const speed = clamp(dx * 4, -560, 560);
    vx += (speed - vx) * (1 - Math.exp(-9 * dt));
    x = clamp(x + vx * dt, layout.half, layout.width - layout.half);
    const targetY = p?.y ?? layout.height * .6;
    const approach = Math.abs(dx) > 5 ? Math.min(y + 65 * dt, targetY - Math.min(18, Math.abs(dx) * .18)) : targetY;
    y += clamp(approach - y, -235 * dt, 270 * dt);
    if (p && Math.abs(dx) < 5 && Math.abs(p.y - y) < 2) land(p, x);
    if (!p && Math.abs(dx) < 2 && Math.abs(y - targetY) < 2) {
      state = 'waiting';
    }
  }

  function tick(interval) {
    if (dragNeedsPaint) {
      dragNeedsPaint = false;
      if (gesture?.dragged) display();
    }
    if (gesture?.dragged && edgeDirection) {
      const before = scrollY;
      const next = clamp(before + edgeDirection * Math.min(interval, 40) * .72, 0, layout.maxScroll);
      if (Math.abs(next - before) >= .5) {
        scrollPage(next);
        return true;
      }
    }
    if (state === 'waiting' && motion && layout.visible.length) state = 'gliding';
    if (state === 'rest' && quietPoseUntil) {
      if (performance.now() < quietPoseUntil) return true;
      quietPoseUntil = 0;
      display();
    }
    if (state !== 'falling' && state !== 'gliding') return false;
    let remaining = Math.min(interval / 1000, .05);
    while (remaining > .00001 && (state === 'falling' || state === 'gliding')) {
      const dt = Math.min(remaining, 1 / 90);
      remaining -= dt;
      airtime += dt;
      if (state === 'falling') fall(dt);
      else glide(dt);
    }
    display();
    return state === 'falling' || state === 'gliding';
  }

  function toss(horizontal, vertical, kind = '', greetAfter = false) {
    cancelTravel();
    hasInteracted = true;
    manualFlight = kind;
    greetOnLanding = greetAfter;
    if (motion && kind === 'throw') dialogue.fly('throw');
    if (motion) launch(horizontal, vertical);
    else {
      const target = nearest(x + horizontal * .4, y, false);
      if (target) land(target, x + horizontal * .4);
      else settleQuietly();
      quietPoseUntil = performance.now() + 220;
      redraw();
    }
    display();
  }

  function resetCharge() {
    clearTimeout(chargeTimer);
    const charged = button.hasAttribute('data-charged');
    button.removeAttribute('data-charged');
    return charged;
  }

  function beginCharge() {
    resetCharge();
    chargeTimer = setTimeout(() => {
      button.setAttribute('data-charged', '');
      dialogue.show('Ready for launch!');
      display();
    }, 520);
  }

  function cancelTap(drop = false) {
    if (!pendingTap) return;
    clearTimeout(pendingTap.timer);
    pendingTap = null;
    button.removeAttribute('data-tap-pending');
    if (drop && state === 'held' && !gesture) toss(0, 0);
  }

  function five(point) {
    cancelTravel();
    cancelTap();
    resetCharge();
    if (state === 'held') {
      if (support) state = 'rest';
      else toss(0, 0);
    }
    dialogue.show('High five!');
    actions.highFive(point);
    display();
  }

  function singleTap(point, type) {
    button.toggleAttribute('data-tap-pending', point.y > y);
    pendingTap = { ...point, type, timer: setTimeout(() => {
      cancelTap();
      jump();
    }, 285) };
  }

  function jump(charged = false) {
    if (motion || charged) dialogue.show(charged ? 'Here I go!' : 'A little jump!', 1200);
    const speed = Math.min(510, layout.height * .62);
    toss(0, -speed * (charged ? 1.35 : 1), 'jump', !charged);
  }

  function throwMascot(horizontal, vertical) {
    if (motion && Math.abs(horizontal) > 650) {
      flourish?.cancel();
      flourish = figure.animate([
        { transform: 'rotate(0)' },
        { transform: `rotate(${Math.sign(horizontal) * 360}deg)` },
      ], { duration: 410, easing: 'ease-out' });
    }
    toss(horizontal, vertical, 'throw');
  }

  function move(event) {
    if (event.pointerId !== gesture?.id) return;
    const dx = event.clientX - gesture.startX;
    const dy = event.clientY - gesture.startY;
    if (!gesture.dragged && Math.hypot(dx, dy) < 5) return;
    if (!gesture.dragged) {
      resetCharge();
      dialogue.clear();
    }
    gesture.dragged = true;
    x = clamp(gesture.originX + dx, layout.half, layout.width - layout.half);
    y = clamp(gesture.originY + dy, layout.header + layout.body, layout.height - 3);
    const edge = Math.min(68, layout.height * .12);
    const fromTop = event.clientY - layout.header;
    const fromBottom = layout.height - event.clientY;
    edgeDirection = fromTop < edge ? -clamp(1 - fromTop / edge, 0, 1) : clamp(1 - fromBottom / edge, 0, 1);
    const samples = gesture.samples;
    samples.push({ x, y, time: event.timeStamp });
    while (samples.length > 1 && samples[0].time < event.timeStamp - 110) samples.shift();
    dragNeedsPaint = true;
    redraw();
  }

  function release(event, cancelled = false) {
    if (!gesture || (event.pointerId != null && event.pointerId !== gesture.id)) return;
    if (!cancelled) move(event);
    const { id, dragged, samples, secondTap } = gesture;
    gesture = null;
    edgeDirection = 0;
    const charged = resetCharge();
    if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
    const first = samples[0];
    const seconds = Math.max(.016, (event.timeStamp - first.time) / 1000);
    const speed = (distance) => clamp(distance / seconds, -1100, 1100);
    if (cancelled) {
      if (charged) dialogue.clear();
      toss(0, 0);
    }
    else if (dragged) {
      const horizontal = speed(x - first.x);
      const vertical = speed(y - first.y);
      if (Math.hypot(horizontal, vertical) < 150 && dropTarget()) toss(0, 0, 'drop');
      else throwMascot(horizontal, vertical);
    }
    else if (charged) jump(true);
    else if (secondTap) five({ x: event.clientX, y: event.clientY });
    else singleTap({ x: event.clientX, y: event.clientY }, event.pointerType);
  }

  button.addEventListener('pointerdown', event => {
    if (gesture || !event.isPrimary || event.button !== 0) return;
    const secondTap = pendingTap?.type === event.pointerType && Math.hypot(event.clientX - pendingTap.x, event.clientY - pendingTap.y) <= 28;
    cancelTap();
    actions.stop();
    throwOrigin = projectHere();
    if (state === 'falling' || state === 'gliding') dialogue.show('Nice catch!');
    keyboardHeld = false;
    flourish?.cancel();
    impact?.cancel();
    manualFlight = '';
    greetOnLanding = false;
    beginCharge();
    hasInteracted = true;
    gesture = { id: event.pointerId, startX: event.clientX, startY: event.clientY, originX: x, originY: y, dragged: false, secondTap, samples: [{ x, y, time: event.timeStamp }] };
    button.setPointerCapture(event.pointerId);
    state = 'held';
    display();
  });
  button.addEventListener('pointermove', move);
  button.addEventListener('pointerup', event => release(event));
  for (const type of ['pointercancel', 'lostpointercapture']) button.addEventListener(type, event => release(event, true));
  function releaseKeyboard() {
    if (!keyboardHeld) return;
    keyboardHeld = false;
    if (resetCharge()) dialogue.clear();
    if (state === 'rest') actions.idle();
  }
  button.addEventListener('blur', releaseKeyboard);
  function suspend() {
    cancelTravel();
    if (gesture) release({ timeStamp: performance.now() }, true);
    cancelTap(true);
    releaseKeyboard();
    actions.stop();
  }
  window.addEventListener('blur', suspend);
  window.addEventListener('pagehide', suspend);
  window.addEventListener('focus', () => { if (state === 'rest') actions.idle(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
    else if (state === 'rest') actions.idle();
  });
  button.addEventListener('click', event => {
    if (event.detail !== 0 || gesture) return;
    releaseKeyboard();
    cancelTap();
    jump();
  });

  function cancelTravel() {
    if (!travel) return;
    travel = null;
    manualFlight = '';
    throwOrigin = null;
    airtime = 0;
    redraw();
  }

  for (const type of ['wheel', 'pointerdown']) {
    window.addEventListener(type, cancelTravel, { passive: true, capture: true });
  }

  function advanceTravel() {
    if (!travel) return false;
    const { surface, fromX, fromY, fromScroll, toScroll, started, duration } = travel;
    const t = motion ? clamp((performance.now() - started) / duration, 0, 1) : 1;
    const ease = t * t * (3 - 2 * t);
    const arc = 4 * ease * (1 - ease);
    const landingX = (surface.left + surface.right) / 2;
    const landingY = surface.top - toScroll;
    const lift = Math.min(74, Math.max(0, Math.min(fromY, landingY) - layout.header - layout.body * 1.8));
    scrollPage(fromScroll + (toScroll - fromScroll) * ease);
    x = fromX + (landingX - fromX) * ease;
    y = fromY + (landingY - fromY) * ease - arc * lift;
    if (t === 1) {
      previousScroll = scrollY;
      dialogue.setProject(travel.chapter.id);
      travel = null;
      land({ ...surface, y: surface.top - previousScroll }, landingX);
    }
    display();
    return true;
  }

  function aimForProject(direction, origin) {
    const index = chapters.findIndex(el => el.id === origin);
    const chapter = chapters[index + direction];
    if (index < 0 || !chapter) return false;
    const heading = chapter.querySelector('h3');
    const surface = landings.titleSurface(heading);
    if (!surface) return false;
    const fromScroll = scrollY;
    const toScroll = clamp(surface.top - (layout.height + layout.header) / 2, 0, layout.maxScroll);
    travel = { chapter, surface, fromX: x, fromY: y, fromScroll, toScroll, started: performance.now(),
      duration: Math.min(1200, 700 + Math.abs(toScroll - fromScroll) * .32) };
    actions.stop();
    flourish?.cancel();
    impact?.cancel();
    dialogue.clear();
    hasInteracted = true;
    support = null;
    throwOrigin = origin;
    manualFlight = 'throw';
    greetOnLanding = false;
    state = 'gliding';
    vx = vy = 0;
    if (motion) dialogue.fly('travel');
    advanceTravel();
    redraw();
    return true;
  }

  document.addEventListener('keydown', event => {
    if (document.body.classList.contains('drawer-open')) return;
    if (gesture || button.hidden || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const focused = event.target === button;
    if (!focused && (event.target.isContentEditable || event.target.closest?.('input, textarea, select, button, a, summary, [role="textbox"]') || !window.getSelection()?.isCollapsed)) return;
    if (focused && event.key === 'Enter' && event.repeat) {
      event.preventDefault();
      return;
    }
    if (event.key.toLowerCase() === 'h') {
      event.preventDefault();
      if (!event.repeat) {
        releaseKeyboard();
        flourish?.cancel();
        five();
      }
      return;
    }
    if (event.key === ' ' && focused) {
      event.preventDefault();
      if (!keyboardHeld) { cancelTravel(); cancelTap(true); actions.stop(); keyboardHeld = true; beginCharge(); }
      return;
    }
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const line = scrollY + (layout.header + layout.height) / 2;
    const readingProject = travel?.chapter.id ?? chapterBounds.find(p => p.top <= line && line < p.bottom)?.id;
    if (!focused && !(event.shiftKey && readingProject)) return;
    event.preventDefault();
    if (event.repeat || keyboardHeld) return;
    const direction = event.key === 'ArrowLeft' ? -1 : 1;
    const origin = readingProject ?? projectHere();
    if (event.shiftKey && origin) {
      if (aimForProject(direction, origin)) cancelTap();
      return;
    }
    if (travel) return;
    cancelTap();
    throwOrigin = projectHere();
    throwMascot(direction * 460, -360);
  });
  button.addEventListener('keyup', event => {
    if (event.key !== ' ' || !keyboardHeld) return;
    event.preventDefault();
    keyboardHeld = false;
    jump(resetCharge());
  });

  return { ready, measure, position, tick, advanceTravel, cancelTravel,
    isLandingTitle: heading => heading.contains(travel?.surface.element ?? support ?? null),
  };
}
