import Lenis from './vendor/lenis/lenis.mjs';
import { createScene } from './art.js';
import { createCursorTrail } from './cursor-trail.js';
import { createCompanion } from './companion.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const coarsePointer = matchMedia('(pointer: coarse)');
const root = document.documentElement;
const hero = document.querySelector('.hero');
const stage = document.querySelector('.hero-stage');
const heroArtwork = document.querySelector('.hero-media');
const heroMedia = heroArtwork.querySelector('canvas');
const heroCenter = document.querySelector('.hero-center');
const heroBottom = document.querySelector('.hero-bottom');
const progressBar = document.querySelector('.page-progress');
const navSections = Array.from(document.querySelectorAll('.header nav a[href^="#"]'), (link) => ({
  link, section: document.getElementById(link.hash.slice(1)), top: 0,
}));
const trail = createCursorTrail(document.querySelector('.cursor-trail'), redraw);
const companion = createCompanion(redraw, top => {
  if (lenis) lenis.scrollTo(top, { immediate: true });
  else window.scrollTo({ top, behavior: 'instant' });
});
const clamp = (n) => Math.min(1, Math.max(0, n));
const ease = 'cubic-bezier(.22,1,.36,1)';
const scenes = Array.from(document.querySelectorAll('[data-scene]'), (canvas) => createScene(canvas, invalidateArtwork)).filter(Boolean);
const sceneMetrics = scenes.map((scene) => ({
  scene,
  bounds: scene.element === heroMedia ? hero : scene.element.closest('[data-art-reveal], .about-signals'),
  parallax: !['portal', 'stack', 'signals'].includes(scene.element.dataset.scene),
  top: 0, height: 0, progress: 0, visible: false, parallaxStep: -1, coverage: 0, paintedAt: 0,
}));
const signalsScene = scenes.find(({ element }) => element.dataset.scene === 'signals');
const animations = new Map();
const headingLift = [
  { transform: 'perspective(700px) translate3d(-.08em, 1.16em, 0) rotateX(-54deg) rotateZ(-5deg) scaleY(1.12)', opacity: 0, easing: 'cubic-bezier(.18,.62,.30,1)' },
  { transform: 'perspective(700px) translate3d(.008em, .13em, 0) rotateX(-16deg) rotateZ(-1deg) scaleY(1.025)', opacity: .89, offset: .37, easing: 'cubic-bezier(.2,.68,.32,1)' },
  { transform: 'perspective(700px) translate3d(0, -.015em, 0) rotateX(3deg)', opacity: 1, offset: .73, easing: 'ease-out' },
  { transform: 'perspective(700px) translate3d(0, 0, 0) rotateX(0deg)', opacity: 1 },
];
const glintStops = [
  { x: -100, opacity: 0, offset: 0 },
  { x: -39, opacity: .98, offset: .34 },
  { x: 38, opacity: .83, offset: .70 },
  { x: 116, opacity: 0, offset: 1 },
];

let frame = 0;
let lenis = null;
let scrollClock = 0;
let lastFrame = 0;
let refreshInterval = 1000 / 60;
let averagePaint = 0;
let lastRender = 0;
let nextRender = 0;
let lastScrollAt = -Infinity;
let time = 0;
let x = 0, y = 0, targetX = 0, targetY = 0;
let fullMotion = false;
let staticNeedsPaint = true;
let layoutDirty = true;
let scrollDirty = true;
let viewport = 0, viewportWidth = 0, scrollRange = 1, heroRange = 1, heroTop = 0;
let positionedAt = -1;
let visibleArtwork = 0;
let activeNav = null;
let lastHeroLift;

function play(element, frames, options) {
  animations.get(element)?.cancel();
  const animation = element.animate(frames, { easing: ease, ...options });
  animations.set(element, animation);
  const forget = () => {
    if (animations.get(element) === animation) animations.delete(element);
  };
  animation.finished.then(forget, forget);
}

function letterLayer(className, text) {
  const layer = document.createElement('span');
  layer.className = className;
  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.letters = text;
  return layer;
}

function splitTitleWord(word, delay) {
  const mask = word.parentElement;
  let upper = mask.querySelector('.is-upper');
  let lower = mask.querySelector('.is-lower');
  if (!upper) {
    upper = letterLayer('title-slice is-upper', word.textContent);
    lower = letterLayer('title-slice is-lower', word.textContent);
    mask.append(upper, lower);
  }

  for (const [slice, direction] of [[upper, -1], [lower, 1]]) {
    play(slice, [
      { transform: `translate3d(${direction * .66}em, 0, 0) skewX(${direction * 12}deg)`, opacity: 0, easing: 'cubic-bezier(.16,.65,.24,1)' },
      { transform: `translate3d(${direction * .16}em, 0, 0) skewX(${direction * 3}deg)`, opacity: 1, offset: .33, easing: 'cubic-bezier(.25,.60,.35,1)' },
      { transform: 'translate3d(0, 0, 0) skewX(0deg)', opacity: .94, offset: .69, easing: 'ease-out' },
      { transform: 'translate3d(0, 0, 0) skewX(0deg)', opacity: 0 },
    ], { duration: 1120, delay: delay + (direction > 0 ? 48 : 0), fill: 'backwards', easing: 'linear' });
  }
  play(word, [
    { opacity: 0 }, { opacity: 0, offset: .62 }, { opacity: 1, offset: .90 }, { opacity: 1 },
  ], { duration: 1120, delay, fill: 'backwards', easing: 'linear' });
}

function revealContactTitle(heading, delay) {
  play(heading, [
    { transform: 'scale(.76, .86)', opacity: .12, easing: 'cubic-bezier(.18,.54,.2,1)' },
    { transform: 'scale(.99)', opacity: .94, offset: .63, easing: 'ease-out' },
    { transform: 'scale(1)', opacity: 1 },
  ], { duration: 1240, delay, fill: 'backwards', easing: 'linear' });

  heading.closest('.contact').querySelectorAll('.contact-echo span').forEach((ring, index) => {
    play(ring, [
      { transform: 'scale(.27, .56)', opacity: 0, easing: 'ease-out' },
      { transform: 'scale(.63, .84)', opacity: .62, offset: .26, easing: 'cubic-bezier(.2,.54,.36,1)' },
      { transform: 'scale(1.12, 1.2)', opacity: .13, offset: .78, easing: 'ease-out' },
      { transform: 'scale(1.19, 1.28)', opacity: 0 },
    ], { duration: 1730, delay: delay + index * 185, fill: 'backwards', easing: 'linear' });
  });
}

function revealWorkTitle(heading, delay) {
  heading.querySelectorAll(':scope > span > span:first-child').forEach((line, index) => {
    const side = index === 0 ? -1 : 1;
    play(line, [
      { transform: `translate3d(${side * 106}%, ${index ? -12 : 12}%, 0)`, opacity: .18 },
      { transform: 'translate3d(0, 0, 0)', opacity: 1 },
    ], { duration: 880, delay: delay + index * 145, fill: 'backwards' });
  });
  play(heading.querySelector('.work-reveal-line'), [
    { transform: 'scaleX(0) translate3d(0, 0, 0)', opacity: 0 },
    { transform: 'scaleX(1) translate3d(0, 0, 0)', opacity: .92, offset: .48 },
    { transform: 'scaleX(1.24) translate3d(24px, 0, 0)', opacity: 0 },
  ], { duration: 770, delay: delay + 260, fill: 'backwards' });
}

function revealHeading(heading, delay = 0) {
  if (heading.closest('.chapter') && companion.isLandingTitle(heading)) return;
  if (fullMotion && coarsePointer.matches) {
    play(heading, [
      { transform: 'translate3d(0, 12px, 0)', opacity: .26 },
      { transform: 'translate3d(0, 0, 0)', opacity: 1 },
    ], { duration: 540, delay, fill: 'backwards' });
    return;
  }
  const style = heading.dataset.headingMotion;
  if (fullMotion && style === 'shutter') {
    revealWorkTitle(heading, delay);
    return;
  }
  if (fullMotion && style === 'focus') {
    revealContactTitle(heading, delay);
    return;
  }
  if (fullMotion && style === 'trace') {
    heading.querySelectorAll(':scope > span > span:first-child').forEach((word, index) => {
      play(word, [
        { transform: 'translate3d(-104%, 0, 0) skewX(-8deg)', opacity: .44 },
        { transform: 'translate3d(0, 0, 0) skewX(0deg)', opacity: 1 },
      ], { duration: 1050, delay: delay + index * 105, fill: 'backwards' });
    });
    return;
  }

  Array.from(heading.querySelectorAll(':scope > span > span:first-child')).forEach((word, index) => {
    const start = delay + index * (fullMotion ? 96 : 75);
    if (!fullMotion) {
      play(word, [{ opacity: .62 }, { opacity: 1 }], { duration: 480, delay: start, fill: 'backwards' });
      return;
    }
    if (style === 'split') {
      splitTitleWord(word, start);
      return;
    }
    if (style !== 'glint') {
      play(word, [
        { opacity: 0, transform: 'translate3d(0, .27em, 0)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 860, delay: start, fill: 'backwards' });
      return;
    }
    let glint = word.querySelector('.word-glint');
    if (!glint) {
      glint = document.createElement('span');
      glint.className = 'word-glint';
      glint.setAttribute('aria-hidden', 'true');
      glint.append(letterLayer('word-glint-ink', word.textContent));
      word.append(glint);
    }
    play(word, headingLift, { duration: 1140, delay: start, fill: 'backwards', easing: 'linear' });
    const timing = { duration: 840, delay: start + 215, fill: 'backwards', easing: 'cubic-bezier(.35,.08,.36,1)' };
    play(glint, glintStops.map(({ x, opacity, offset }) => ({
      transform: `translate3d(${x}%, 0, 0)`, opacity, offset,
    })), timing);
    play(glint.firstElementChild, glintStops.map(({ x, offset }) => ({
      transform: `translate3d(${-x}%, 0, 0)`, offset,
    })), timing);
  });
}

function revealArtwork(media, from, delay = 0) {
  if (!fullMotion) {
    play(media, [{ opacity: .48 }, { opacity: 1 }], { duration: 850, delay, fill: 'backwards' });
    return;
  }
  if (coarsePointer.matches) {
    play(media.firstElementChild, [
      { transform: 'scale(1.035)', opacity: .26 },
      { transform: 'scale(1)', opacity: 1 },
    ], { duration: 720, delay, fill: 'backwards' });
    return;
  }
  const mask = media.firstElementChild;
  const surface = mask.firstElementChild;
  const timing = { duration: 1430, delay, fill: 'backwards' };
  if (from === 'portal') {
    play(mask, [
      { transform: 'scale(.70, .78)', opacity: .06 },
      { transform: 'scale(1)', opacity: 1 },
    ], timing);
  } else {
    const dx = from === 'right' ? 100 : from === 'left' ? -100 : 0;
    const dy = from === 'bottom' ? 100 : 0;
    const rest = 'translate3d(0, 0, 0)';
    play(mask, [{ transform: `translate3d(${dx}%, ${dy}%, 0)`, opacity: .30 }, { transform: rest, opacity: 1 }], timing);
    play(surface, [{ transform: `translate3d(${-dx}%, ${-dy}%, 0)` }, { transform: rest }], timing);
  }
  play(surface.querySelector('canvas'),
    [{ scale: '1.24' }, { scale: '1' }],
    { duration: 1660, delay, fill: 'backwards' });
  if (media.classList.contains('chapter-media')) revealChapterDetails(media, from, delay);
}

function revealChapterDetails(media, from, delay) {
  const chapter = media.parentElement;
  let scan = media.querySelector('.chapter-scan');
  if (!scan) {
    scan = document.createElement('span');
    scan.className = 'chapter-scan';
    media.querySelector('.art-surface').append(scan);
  }
  const direction = from === 'right' ? 1 : -1;
  let prism = chapter.querySelector('.chapter-prism');
  if (!prism) {
    prism = document.createElement('span');
    prism.className = 'chapter-prism';
    prism.setAttribute('aria-hidden', 'true');
    chapter.append(prism);
  }
  play(prism, [
    { transform: `translate3d(${direction * 38}%, 0, 0) scaleX(.24)`, opacity: 0 },
    { transform: 'translate3d(0, 0, 0) scaleX(1)', opacity: .82, offset: .42, easing: 'ease-out' },
    { transform: `translate3d(${direction * -32}%, 0, 0) scaleX(1.12)`, opacity: 0 },
  ], { duration: 1280, delay: delay + 40, fill: 'backwards' });

  play(scan, [
    { transform: `translate3d(${direction * 54}%, 0, 0) skewX(-11deg)`, opacity: 0, easing: 'ease-out' },
    { transform: `translate3d(${direction * 15}%, 0, 0) skewX(-11deg)`, opacity: .76, offset: .32, easing: 'ease-out' },
    { transform: `translate3d(${direction * -27}%, 0, 0) skewX(-11deg)`, opacity: .42, offset: .73, easing: 'ease-in' },
    { transform: `translate3d(${direction * -62}%, 0, 0) skewX(-11deg)`, opacity: 0 },
  ], { duration: 1540, delay, fill: 'backwards', easing: 'linear' });

  const details = chapter.querySelectorAll('.chapter-meta span, .chapter-next svg');
  details.forEach((detail, index) => {
    play(detail, [
      { opacity: 0, transform: 'translate3d(-9px, 0, 0)' }, { opacity: 1, transform: 'none' },
    ], { duration: 670, delay: delay + 160 + index * 86, fill: 'backwards' });
  });
}

function opening() {
  revealArtwork(heroArtwork, 'portal');
  revealHeading(hero.querySelector('h1'), 170);
  revealHeading(hero.querySelector('.hero-role'), 345);
  play(heroBottom,
    [{ transform: fullMotion ? 'translate3d(0, 25%, 0)' : 'none', opacity: fullMotion ? .15 : .62 }, { transform: 'none', opacity: 1 }],
    { duration: 1000, delay: 410, fill: 'backwards' });
  if (fullMotion) {
    play(hero.querySelector('.round-arrow svg'), [
      { transform: 'translate3d(0, -5px, 0)' }, { transform: 'translate3d(0, 4px, 0)', offset: .48 }, { transform: 'none' },
    ], { duration: 890, delay: 800, fill: 'backwards' });
  }
}

function measureLayout() {
  const currentScroll = scrollY;
  viewport = innerHeight;
  viewportWidth = innerWidth;
  scrollRange = Math.max(1, root.scrollHeight - viewport);
  heroRange = Math.max(1, hero.offsetHeight - stage.offsetHeight);
  heroTop = hero.getBoundingClientRect().top + currentScroll;
  for (const metric of sceneMetrics) {
    const rect = metric.bounds.getBoundingClientRect();
    metric.top = rect.top + currentScroll;
    metric.height = rect.height;
    metric.paintedAt = 0;
  }
  for (const entry of navSections) entry.top = entry.section.getBoundingClientRect().top + currentScroll;
  companion.measure(currentScroll);
  layoutDirty = false;
}

function updateNavigation(currentScroll) {
  const readingLine = currentScroll + Math.min(240, viewport * .23);
  let active = null;
  for (const entry of navSections) {
    if (readingLine < entry.top) break;
    active = entry.link;
  }
  if (scrollRange - currentScroll <= 2) active = navSections.at(-1)?.link ?? null;
  if (active === activeNav) return;
  activeNav?.removeAttribute('aria-current');
  active?.setAttribute('aria-current', 'location');
  activeNav = active;
}

function positionArtwork(currentScroll) {
  updateNavigation(currentScroll);
  const heroProgress = fullMotion ? clamp((currentScroll - heroTop) / heroRange) : 0;
  companion.position(currentScroll, heroProgress, fullMotion);
  progressBar.style.transform = `scaleX(${clamp(currentScroll / scrollRange)})`;
  const heroLift = heroProgress * viewport;
  if (heroLift !== lastHeroLift || scrollDirty) {
    lastHeroLift = heroLift;
    heroCenter.style.translate = `0 ${-heroLift * .19}px`;
    heroCenter.style.opacity = 1 - heroProgress * .89;
    heroBottom.style.translate = `0 ${heroProgress * 44}px`;
    heroBottom.style.opacity = 1 - heroProgress * .80;
  }
  visibleArtwork = 0;

  for (const metric of sceneMetrics) {
    const top = metric.top - currentScroll;
    const onscreen = top < viewport && top + metric.height > 0;
    metric.visible = fullMotion && onscreen;
    if (!metric.visible) continue;
    visibleArtwork++;
    const overlap = Math.min(viewport, top + metric.height) - Math.max(0, top);
    metric.coverage = overlap / viewport;
    const travel = clamp((viewport - top) / (viewport + metric.height));
    metric.progress = metric.scene.element === heroMedia ? heroProgress : travel;
    const step = Math.round(travel * 208);
    if (metric.parallax && step !== metric.parallaxStep) {
      metric.parallaxStep = step;
      metric.scene.element.style.transform = `translate3d(0, ${52 - step * .5}px, 0) scale(${1.06 + step / 208 * .12})`;
    }
  }
  positionedAt = currentScroll;
  scrollDirty = false;
}

function render(now) {
  frame = 0;
  if (document.hidden) return;
  const interval = lastFrame ? now - lastFrame : refreshInterval;
  if (lastFrame && interval > 0 && interval < 24) refreshInterval += (interval - refreshInterval) * .14;
  lastFrame = now;
  scrollClock += interval > 100 ? refreshInterval : interval;
  lenis?.raf(scrollClock);
  if (layoutDirty) measureLayout();
  const traveling = companion.advanceTravel();
  const currentScroll = scrollY;
  if (positionedAt >= 0 && currentScroll !== positionedAt) lastScrollAt = now;
  if (scrollDirty || currentScroll !== positionedAt) positionArtwork(currentScroll);
  if (!fullMotion && staticNeedsPaint) {
    for (const { scene } of sceneMetrics) {
      scene.element.style.transform = '';
      scene.draw(0, scene.element === heroMedia ? 0 : .49);
    }
    for (const metric of sceneMetrics) metric.parallaxStep = -1;
    staticNeedsPaint = false;
  }
  const trailActive = trail.tick(now);
  const companionActive = traveling || companion.tick(interval);
  if (!visibleArtwork) {
    lastRender = nextRender = 0;
  } else if (now + 1 >= nextRender) {
    const paintStart = performance.now();
    const scrolling = now - lastScrollAt < 140;
    const touch = coarsePointer.matches;
    const cadence = scrolling ? (touch ? 64 : 25) : (touch ? 1000 / 30 : 1000 / 60);
    let nextScene;
    let best = -Infinity;
    for (const metric of sceneMetrics) {
      if (!metric.visible) continue;
      if (scrolling && touch && metric.paintedAt) continue;
      const wait = cadence * (metric.coverage < .22 ? 2 : 1);
      const age = now - metric.paintedAt;
      if (metric.paintedAt && age + 1 < wait) continue;
      const priority = (metric.paintedAt ? age / wait : 3) + metric.coverage;
      if (priority <= best) continue;
      best = priority;
      nextScene = metric;
    }
    if (nextScene) {
      const delta = lastRender ? Math.min(now - lastRender, 50) : cadence;
      time += delta / 1000;
      lastRender = now;
      const follow = 1 - Math.exp(-delta / 310);
      x += (targetX - x) * follow;
      y += (targetY - y) * follow;
      nextScene.scene.draw(time, nextScene.progress, x, y);
      nextScene.paintedAt = now;
      averagePaint += (performance.now() - paintStart - averagePaint) * .16;
      nextRender = now + Math.max(scrolling ? cadence : cadence * .5, averagePaint * 3);
    }
  }
  if (visibleArtwork || trailActive || companionActive || lenis?.isScrolling === 'smooth') redraw();
  else lastFrame = 0;
}

function redraw() {
  if (!frame && !document.hidden) frame = requestAnimationFrame(render);
}

function invalidateArtwork() {
  staticNeedsPaint = true;
  layoutDirty = scrollDirty = true;
  redraw();
}

function updateMotion() {
  fullMotion = !reduced.matches;
  root.classList.toggle('motion-on', fullMotion);
  root.classList.toggle('motion-gentle', !fullMotion);
  animations.forEach((animation) => animation.cancel());
  lenis?.destroy();
  lenis = null;
  if (fullMotion) {
    lenis = new Lenis({ autoRaf: false, smoothWheel: true, syncTouch: false, lerp: .115, anchors: false });
    lenis.on('virtual-scroll', redraw);
  }
  trail.setMotion(fullMotion);
  invalidateArtwork();
}

function interruptScroll() {
  companion.cancelTravel();
  if (lenis?.isScrolling !== 'smooth') return;
  lenis.stop();
  lenis.start();
}

document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a[href^="#"]');
  if (!link || !lenis || event.defaultPrevented || event.button !== 0 ||
    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.classList.contains('skip')) {
    interruptScroll();
    return;
  }
  const target = document.getElementById(link.hash.slice(1));
  if (!target) return;

  companion.cancelTravel();
  event.preventDefault();
  if (location.hash !== link.hash) history.pushState(null, '', link.hash);
  const distance = Math.abs(target.getBoundingClientRect().top);
  lenis.scrollTo(target, {
    duration: Math.min(1.25, .52 + distance / 4900),
    easing: (progress) => 1 - (1 - progress) ** 3,
    onComplete() {
      const destination = target === document.body ? hero.querySelector('h1') : target;
      if (!destination.hasAttribute('tabindex')) destination.setAttribute('tabindex', '-1');
      destination.focus({ preventScroll: true });
    },
  });
  redraw();
});
window.addEventListener('popstate', interruptScroll);
window.addEventListener('hashchange', interruptScroll);
const scrollKeys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') companion.cancelTravel();
  if (scrollKeys.has(event.key) && !event.defaultPrevented &&
    !event.target.closest?.('button, summary, input, textarea, select, [contenteditable]')) interruptScroll();
});

reduced.addEventListener('change', updateMotion);
window.addEventListener('resize', () => {
  trail.invalidateSize();
  invalidateArtwork();
}, { passive: true });
window.addEventListener('scroll', redraw, { passive: true });
new ResizeObserver(invalidateArtwork).observe(document.body);
document.fonts.ready.then(invalidateArtwork);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelAnimationFrame(frame);
    frame = lastFrame = lastRender = nextRender = 0;
    return;
  }
  invalidateArtwork();
});
window.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse' || !fullMotion) return;
  targetX = (event.clientX / (viewportWidth || 1) - .5) * 2;
  targetY = (event.clientY / (viewport || 1) - .5) * 2;
  trail.move(event);
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => {
  targetX = targetY = 0;
});

const stackDemo = document.querySelector('.stack-demo');
const stackCanvas = stackDemo.querySelector('canvas');
const stackDescription = stackDemo.querySelector('#stack-description');
const stackControls = stackDemo.querySelector('.stack-controls');
const layerDescriptions = {
  interface: stackDescription.textContent,
  api: 'I use Express and REST APIs to connect features like search and product listings to the server.',
  database: 'I’ve used MongoDB and Firestore to store product listings, study logs, and progress.',
};
stackControls.addEventListener('click', (event) => {
  const control = event.target.closest('button[data-layer]');
  if (!control || control.getAttribute('aria-pressed') === 'true') return;
  stackControls.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
  control.setAttribute('aria-pressed', 'true');
  stackCanvas.dataset.layer = control.dataset.layer;
  stackDescription.textContent = layerDescriptions[control.dataset.layer];
  if (fullMotion) {
    play(stackDescription, [
      { opacity: .34, transform: 'translate3d(0, 5px, 0)' }, { opacity: 1, transform: 'none' },
    ], { duration: 430 });
  }
  invalidateArtwork();
});

function pulseFromTimeline(summary) {
  if (!fullMotion || !signalsScene) return;
  const layer = signalsScene.element.getBoundingClientRect();
  if (!layer.width || !layer.height) return;
  const anchor = summary.getBoundingClientRect();
  signalsScene.pulse(
    (anchor.left - 16 - layer.left) / layer.width,
    (anchor.top + 20 - layer.top) / layer.height,
    time,
  );
  redraw();
}

for (const milestone of document.querySelectorAll('details.credential')) {
  milestone.addEventListener('toggle', () => {
    if (!fullMotion || !milestone.open) return;
    pulseFromTimeline(milestone.querySelector('summary'));
    play(milestone.querySelector('p'), [
      { opacity: .20, transform: 'translate3d(-7px, 0, 0)' }, { opacity: 1, transform: 'none' },
    ], { duration: 460 });
  });
}

function replayOnEntry(groups, fraction, reveal) {
  const armed = new Set(groups.keys());
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      const pending = groups.get(target);
      if (!isIntersecting) {
        if (armed.has(target)) continue;
        armed.add(target);
        pending?.setAttribute('data-reveal-pending', '');
        const scope = pending ?? target;
        for (const [element, animation] of animations) {
          if (scope.contains(element)) animation.cancel();
        }
      } else if (intersectionRatio > 0 && intersectionRatio + .0001 >= fraction && armed.delete(target)) {
        pending?.removeAttribute('data-reveal-pending');
        reveal(target, pending);
      }
    }
  }, { threshold: [0, fraction] });
  for (const [target, pending] of groups) {
    pending?.setAttribute('data-reveal-pending', '');
    observer.observe(target);
  }
}

const textGroups = new Map(Array.from(document.querySelectorAll('.reveal'), (group) => [
  group, group.matches('.kinetic') ? group : group.querySelector(':scope > .kinetic'),
]));
replayOnEntry(textGroups, .12, (group, heading) => {
  if (heading) revealHeading(heading);
  const elements = group === heading ? [] : heading ? [...group.children].filter((child) => child !== heading) : [group];
  const delay = heading ? 240 : 0;
  let details = elements;
  if (group.matches('.work-index')) details = group.querySelectorAll(':scope > p, li');
  if (group.matches('.skills, .milestones, .stack-caption')) {
    details = group.querySelectorAll(':scope > h3, :scope > p, .skill-category, .credential, .stack-controls');
  }
  const line = group.querySelector('.credential-line');
  if (fullMotion && line) {
    play(line, [{ scale: '1 0', opacity: 0 }, { scale: '1 1', opacity: 1 }],
      { duration: 1040, delay: 100, fill: 'backwards' });
  }
  [...details].forEach((element, index) => {
    const start = delay + index * 64;
    play(element,
      [{ transform: fullMotion ? 'translate3d(0, 27px, 0)' : 'none', opacity: fullMotion ? .26 : .62 }, { transform: 'none', opacity: 1 }],
      { duration: fullMotion ? 800 : 480, delay: start, fill: 'backwards' });
    if (!fullMotion || coarsePointer.matches || !element.matches('.tags, .socials, .skill-category')) return;
    const items = element.matches('.skill-category') ? element.querySelectorAll('li') : element.children;
    [...items].forEach((item, itemIndex) => play(item,
      [{ opacity: 0, transform: 'translate3d(0, 10px, 0)' }, { opacity: 1, transform: 'none' }],
      { duration: 580, delay: start + 35 + itemIndex * (element.matches('.skill-category') ? 34 : 53), fill: 'backwards' }));
  });
});

const artGroups = new Map(Array.from(document.querySelectorAll('[data-art-reveal]'), (media) => [media.parentElement, media]));
replayOnEntry(artGroups, .08, (_, media) => revealArtwork(media, media.dataset.artReveal));

updateMotion();
replayOnEntry(new Map([[stage, null]]), .45, opening);
