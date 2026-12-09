const greetings = {
  hero: ['Hey! Glad you’re here.', 'Go on, see how far you can throw me.', 'Okay, one more jump.'],
  work: ['Pick a project. I’ll come with you.', 'Wait up, I’ve got little legs.'],
  about: ['This is where you get to know Prithvi.', 'I’m just here for the hoodie.'],
  contact: ['Got something in mind? Send Prithvi an email.', 'Tell him the little guy sent you.'],
};

const projectNotes = {
  skillbridge: [
    'Know how to code? Swap a frontend lesson for a DevOps lesson.',
    'If you’d rather pay for a lesson, check the teaching offers. Start with whatever fits your budget.',
    'Got something you can teach? Check the learning requests. Someone might already be looking for it.',
  ],
  shopkart: [
    'Pick a category on ShopKart, then filter for what you want.',
    'Curious how it works? React shows the listings, Express fetches them, and MongoDB stores them.',
  ],
  tracker: [
    'Keep your study notes, projects, and useful links in one place.',
    'Set a goal for the week and log what you get done. You can see your progress and your streak on the dashboard.',
    'The tracker saves your study logs and progress in Firestore, so they’re there when you come back.',
  ],
  finance: [
    'Wondering where your money went this month? Check the charts.',
    'Take a look at the charts. You can dig into where you spent the most.',
    'Switching currencies? The dashboard fetches the exchange rate for you.',
  ],
};

const flightLines = {
  fall: ['Whoa!', 'Here we go!', 'Wheee!'],
  throw: ['Wheee!', 'That was a good throw!', 'I’m flying!'],
  travel: ['Wheee!', 'I could get used to this!'],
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
    width = caption.offsetWidth;
    height = caption.offsetHeight;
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
    show(options[index % options.length], 2900);
  }

  function place(x, y, layout, gliding) {
    if (caption.hidden) return;
    const center = Math.max(8 + width / 2, Math.min(layout.width - 8 - width / 2, x));
    const tail = Math.max(9, Math.min(width - 9, x - center + width / 2));
    const gap = gliding ? layout.body * .68 + 9 : 8;
    const fitsBelow = y + height + 10 < layout.height;
    const below = fitsBelow && (gliding || y - layout.body - height - gap < layout.header);
    caption.toggleAttribute('data-below', below);
    caption.style.bottom = below ? 'auto' : `calc(100% + ${gap}px)`;
    caption.style.left = `${layout.half + center - x}px`;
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
