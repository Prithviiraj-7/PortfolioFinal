const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

export function createTextLandings(button) {
  const hero = document.querySelector('.hero');
  const stage = hero.querySelector('.hero-stage');
  const center = hero.querySelector('.hero-center');
  const headings = 'h1.kinetic, h2.kinetic, h3.kinetic';
  const smallText = [
    '.work-index > p', '.chapter-meta > span', '.chapter-copy > p', '.about-lead p',
    '.stack-caption h3', '.skills h3', '.milestones h3', '.skill-category dt',
    '.credential[open] > p', '.contact-inner > p', '.footer > span',
  ].join(', ');
  let surfaces = [];
  let release = 0;
  const layout = { width: 0, height: 0, header: 0, half: 0, body: 0, visible: [] };

  function measure(scroll) {
    const style = getComputedStyle(button);
    layout.width = document.documentElement.clientWidth;
    layout.height = innerHeight;
    layout.half = parseFloat(style.width) / 2;
    layout.body = parseFloat(style.height) * .96;
    layout.header = document.querySelector('.header').offsetHeight;
    const stageBox = stage.getBoundingClientRect();
    const lift = parseFloat(center.style.translate.split(' ')[1]) || 0;
    release = hero.getBoundingClientRect().bottom + scroll - stageBox.height;
    const controls = [...document.querySelectorAll('main a, main button, summary, footer a')].map(el => el.getBoundingClientRect());
    surfaces = [];

    function add(element, box, foot, sticky) {
      if (!box || box.width < 8 || box.height < 1) return;
      const inset = Math.min(box.width * .1, 12);
      let spans = [[Math.max(layout.half, box.left + inset), Math.min(layout.width - layout.half, box.right - inset)]];
      for (const control of controls) {
        if (control.bottom <= foot - layout.body || control.top >= foot + 3) continue;
        const left = control.left - layout.half - 3;
        const right = control.right + layout.half + 3;
        spans = spans.flatMap(([a, b]) => right <= a || left >= b ? [[a, b]] : [[a, Math.min(b, left)], [Math.max(a, right), b]]);
      }
      for (const [left, right] of spans) {
        if (right < left) continue;
        surfaces.push({ element, left, right, sticky, top: sticky ? foot - stageBox.top - lift : foot + scroll });
      }
    }

    for (const heading of document.querySelectorAll(headings)) {
      const words = [...heading.children].filter(el => el.tagName === 'SPAN');
      const sticky = heading.id === 'hero-title';
      const transform = sticky && getComputedStyle(heading).transform;
      const revealY = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m42 : 0;
      const first = words[0]?.getBoundingClientRect();
      if (!first) continue;
      for (const word of words) {
        const box = word === words[0] ? first : word.getBoundingClientRect();
        if (Math.abs(box.top - first.top) < 4) add(word, box, box.top + box.height * .165 - revealY, sticky);
      }
    }
    const range = document.createRange();
    for (const el of document.querySelectorAll(smallText)) {
      range.selectNodeContents(el);
      const line = [...range.getClientRects()].find(box => box.width > 8);
      if (line) add(el, line, line.top + line.height * .17, false);
    }
  }

  function update(scroll, progress) {
    const stickyOffset = Math.min(0, release - scroll) - progress * layout.height * .19;
    const minY = layout.header + layout.body + 3;
    const maxY = layout.height - 4;
    layout.visible.length = 0;
    for (const surface of surfaces) {
      const y = surface.top + (surface.sticky ? stickyOffset : -scroll);
      if (y < minY || y > maxY) continue;
      surface.y = y;
      layout.visible.push(surface);
    }
  }

  function titleSurface(heading) {
    return surfaces.find(surface => heading.contains(surface.element));
  }

  return { layout, measure, update, titleSurface };
}
