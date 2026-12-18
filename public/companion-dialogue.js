const greetings = {
  hero: ['Hello! I’m Hoodie. Welcome to Prithviraj’s portfolio.', 'SkillBridge is Prithviraj’s current project.', 'Feel free to tap me while exploring the portfolio.'],
  work: ['I’ll point out some of the technical details as you explore.', 'The “How it works” buttons explain each project in more detail.'],
  about: ['The interactive diagram shows how Prithviraj uses different tools in his projects.', 'My landings use the actual positions of the headings on this page.'],
  contact: ['Thank you for taking the time to explore Prithviraj’s work.', 'Prithviraj would be happy to connect by email or LinkedIn.'],
};

const projectNotes = {
  skillbridge: [
    'SkillBridge uses a single Post model for both kinds of listing, with a type field to tell them apart.',
    'Accepting a listing request closes it and declines competing requests in the same MongoDB transaction.',
    'Lesson confirmations and ratings live in a separate TeachingSession model.',
  ],
  shopkart: [
    'ShopKart sends the search term, category and sort order in one API request.',
    'The backend checks the stock before changing the cart quantity.',
    'At checkout, Express calculates the total using prices from MongoDB.',
  ],
  tracker: [
    'Each account has its own logs, projects and resources in Firestore.',
    'The streak calculator uses a Set so logs on the same date count once.',
  ],
  finance: [
    'Transactions and budgets share a FinanceContext and are saved in localStorage.',
    'The category charts and monthly trends come from the same transaction list.',
    'The exchange-rate widget fetches INR rates through Axios.',
  ],
};

const flightLines = {
  fall: ['Here we go!', 'On my way!', 'A little jump!'],
  throw: ['What a flight!', 'Here we go!', 'I’m flying!'],
  travel: ['On to the next project!', 'Let’s keep exploring.'],
};

export function createDialogue(button, reposition) {
  const caption = button.querySelector('.companion-caption');
  const announcement = document.querySelector('.companion-announcement');
  const visits = new Map();
  let width = 0;
  let height = 0;
  let expiry;
  let keepUntil = 0;
  let activeProject;
  let noteIndex = 0;
  let introTimer;
  let projectCaption = false;
  let highFiveHintShown = false;
  let highFiveHint = false;
  let lastFall = -Infinity;
  const touch = matchMedia('(hover: none) and (pointer: coarse)');
  const chapters = [...document.querySelectorAll('article.chapter')].map(chapter => chapter.id);

  const captionSize = new ResizeObserver(([entry]) => {
    const box = entry.borderBoxSize[0];
    if (!box || caption.hidden) return;
    width = box.inlineSize;
    height = box.blockSize;
    reposition();
  });
  captionSize.observe(caption, { box: 'border-box' });

  function clear() {
    clearTimeout(expiry);
    caption.hidden = true;
    caption.removeAttribute('data-intro');
    announcement.textContent = '';
    keepUntil = 0;
    projectCaption = false;
    highFiveHint = false;
  }

  function show(text, duration = 1900, intro = false) {
    clearTimeout(introTimer);
    introTimer = null;
    clear();
    caption.textContent = text;
    caption.toggleAttribute('data-intro', intro);
    let tip = '';
    if (intro && !touch.matches) {
      const index = chapters.indexOf(activeProject);
      const arrows = index === 0 ? '→' : index === chapters.length - 1 ? '←' : '← or →';
      tip = `Try Shift + ${arrows}`;
      const hint = document.createElement('span');
      hint.className = 'companion-tip';
      hint.textContent = tip;
      caption.append(hint);
    }
    caption.hidden = false;
    announcement.textContent = tip ? `${text} ${tip}` : text;
    keepUntil = performance.now() + Math.min(1100, duration);
    expiry = setTimeout(clear, duration + (intro && !touch.matches ? 2200 : 0));
  }

  function explain() {
    const notes = projectNotes[activeProject];
    const text = notes[noteIndex % notes.length];
    noteIndex++;
    show(text, 2600 + text.split(/\s+/).length * 240, noteIndex === 1);
    projectCaption = true;
  }

  function queueIntro() {
    if (!activeProject || noteIndex || document.hidden || introTimer) return;
    introTimer = setTimeout(() => {
      introTimer = null;
      if (document.hidden || button.dataset.state !== 'rest') return;
      explain();
      reposition();
    }, 500);
  }

  function setProject(id) {
    if (id !== activeProject) {
      clearTimeout(introTimer);
      introTimer = null;
      if (projectCaption) clear();
      activeProject = id;
      noteIndex = 0;
      button.setAttribute('aria-label', id ? 'Show the next project detail' : 'Say hello to the hoodie mascot');
      button.title = (id ? 'Tap for the next project detail' : 'Tap to say hello') + ' · Double-tap for a high five · Hold to charge or drag to throw';
    }
    queueIntro();
  }

  function greet(element) {
    if (activeProject) { explain(); return; }
    const section = element?.closest('article[id], section[id]')?.id ?? 'hero';
    const options = greetings[section] ?? greetings.work;
    const index = visits.get(section) ?? 0;
    visits.set(section, index + 1);
    const text = options[index % options.length];
    show(text, Math.max(2900, 1600 + text.split(/\s+/).length * 220));
  }

  function place(x, y, layout, gliding) {
    if (caption.hidden) return;
    const center = Math.max(8 + width / 2, Math.min(layout.width - 8 - width / 2, x));
    const tail = Math.max(9, Math.min(width - 9, x - center + width / 2));
    const gap = gliding ? layout.body * .68 + 9 : 8;
    const fitsBelow = y + height + 10 < layout.height;
    const below = fitsBelow && (gliding || y - layout.body - height - gap < layout.header);
    caption.toggleAttribute('data-below', below);
    caption.style.transform = `translate3d(calc(-50% + ${center - x}px), ${below ? 0 : -gap}px, 0)`;
    caption.style.setProperty('--tail', `${tail}px`);
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  window.addEventListener('pagehide', clear);
  function hintHighFive() {
    if (highFiveHintShown || activeProject || !caption.hidden || document.hidden || button.dataset.state !== 'rest') return;
    highFiveHintShown = true;
    show(touch.matches ? 'High five? Tap me twice.' : 'High five? Press H.', 6000);
    highFiveHint = true;
    reposition();
  }

  function fly(kind) {
    const now = performance.now();
    if (kind === 'fall') {
      if (highFiveHint || projectCaption) clear();
      if (document.hidden || now - lastFall < 5000) return;
      lastFall = now;
    }
    const lines = flightLines[kind];
    const index = visits.get(kind) ?? 0;
    visits.set(kind, index + 1);
    show(lines[index % lines.length], 1250);
  }

  return { setProject, queueIntro, greet, place, show, clear, hintHighFive, fly, react(text) { if (performance.now() >= keepUntil) show(text); } };
}
