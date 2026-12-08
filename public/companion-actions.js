export function createCompanionActions(button, perch, onSit) {
  let timer;
  const sheet = new Image();
  sheet.src = new URL('./hoodie-gestures.webp', import.meta.url).href;

  function stop() {
    clearTimeout(timer);
    delete button.dataset.action;
  }

  function canSit() {
    if (document.hidden || !perch()) return false;
    const box = button.getBoundingClientRect();
    const foot = box.bottom + box.height * .23;
    if (foot > innerHeight) return false;
    return [-.3, 0, .3].every(offset => {
      const el = document.elementFromPoint(box.left + box.width * (.5 + offset), foot);
      return !el?.closest('a, summary, button:not(.companion)');
    });
  }

  function idle() {
    stop();
    if (!perch() || document.hidden) return;
    timer = setTimeout(() => {
      if (!canSit()) return;
      button.dataset.action = 'sit';
      onSit();
    }, 3200);
  }

  function play(name, duration) {
    stop();
    button.dataset.action = name;
    timer = setTimeout(idle, duration);
  }

  function highFive(point) {
    const box = button.getBoundingClientRect();
    const right = point && point.x - box.left > box.width / 2;
    const palmX = box.width * (right ? .81 : .19);
    const palmY = box.height * .24;
    const reach = (delta, max) => Math.max(-max, Math.min(max, delta));
    const dx = point ? reach(point.x - box.left - palmX, box.width * .21) : 0;
    const dy = point ? reach(point.y - box.top - palmY, box.height * .2) : 0;
    button.style.setProperty('--hand-side', right ? -1 : 1);
    for (const [key, value] of Object.entries({ 'reach-x': dx, 'reach-y': dy, 'palm-x': palmX + dx, 'palm-y': palmY + dy })) {
      button.style.setProperty('--' + key, value + 'px');
    }
    play('five', 650);
  }

  return { stop, idle, highFive, bow() { play('bow', 900); } };
}
