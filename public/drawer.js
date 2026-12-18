import { projectOrder, caseStudies } from './portfolio-data.js';

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'summary',
  'input:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function animateStagger(nodes, baseDelay = 20) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  [...nodes].forEach((node, index) => {
    node.animate(
      [
        { opacity: 0, transform: 'translate3d(0, 12px, 0)' },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      {
        duration: 380,
        delay: baseDelay + index * 38,
        easing: 'cubic-bezier(.22, 1, .36, 1)',
        fill: 'backwards',
      },
    );
  });
}

export function createDrawer({ onOpen, onClose } = {}) {
  const root = document.getElementById('portfolio-drawer');
  if (!root) {
    return { openProject() {}, close() {}, isOpen: () => false };
  }

  const panel = root.querySelector('.drawer-panel');
  const body = root.querySelector('.drawer-body');
  const closeButton = root.querySelector('.drawer-close');
  const titleNode = root.querySelector('#drawer-title');

  let lastTrigger = null;
  let openState = false;

  function renderProject(id) {
    const activeProject = projectOrder.includes(id) ? id : projectOrder[0];
    const project = caseStudies[activeProject];
    titleNode.textContent = `Project details · ${project.index}`;

    const frag = document.createDocumentFragment();

    const switcher = el('nav', 'drawer-project-tabs');
    switcher.setAttribute('aria-label', 'Switch project');
    for (const key of projectOrder) {
      const item = caseStudies[key];
      const tab = el('button', 'drawer-project-tab', item.title);
      tab.type = 'button';
      tab.setAttribute('aria-current', key === activeProject ? 'true' : 'false');
      tab.addEventListener('click', () => {
        const selectedTab = renderProject(key);
        body.scrollTop = 0;
        selectedTab.focus({ preventScroll: true });
      });
      switcher.append(tab);
    }

    const head = el('section', 'drawer-case-head');
    head.append(
      el('p', 'drawer-case-cat', project.category),
      el('h3', 'drawer-case-title', project.title),
      el('p', 'drawer-case-sub', project.subtitle),
    );

    const tagList = el('ul', 'tags drawer-case-tags');
    for (const tech of project.stack) tagList.append(el('li', '', tech));
    head.append(tagList);

    const linksRow = el('div', 'drawer-cta-row');
    const link = el('a', 'button drawer-primary-btn', project.link.label);
    link.href = project.link.href;
    linksRow.append(link);
    head.append(linksRow);

    const sections = el('div', 'drawer-case-sections');
    for (const section of project.sections) {
      const block = el('article', 'drawer-case-block');
      block.append(el('h4', '', section.heading), el('p', '', section.body));
      sections.append(block);
    }

    frag.append(switcher, head, sections);
    body.replaceChildren(frag);
    animateStagger([switcher, head, ...sections.children], 20);
    return switcher.querySelector('[aria-current="true"]');
  }

  function openProject(id, trigger) {
    lastTrigger = trigger ?? document.activeElement;
    renderProject(id);
    body.scrollTop = 0;
    root.hidden = false;
    openState = true;
    document.body.classList.add('drawer-open');
    onOpen?.();
    requestAnimationFrame(() => {
      if (!openState) return;
      root.classList.add('is-open');
      closeButton.focus({ preventScroll: true });
    });
  }

  function close() {
    if (!openState) return;
    openState = false;
    root.classList.remove('is-open');
    document.body.classList.remove('drawer-open');
    const triggerToFocus = lastTrigger;
    lastTrigger = null;
    if (triggerToFocus && typeof triggerToFocus.focus === 'function' && triggerToFocus.isConnected) {
      triggerToFocus.focus({ preventScroll: true });
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finish = () => {
      if (openState) return;
      root.hidden = true;
      onClose?.();
    };
    if (reduced) finish();
    else {
      let done = false;
      const once = () => {
        if (done) return;
        done = true;
        finish();
      };
      panel.addEventListener('transitionend', once, { once: true });
      setTimeout(once, 320);
    }
  }

  closeButton.addEventListener('click', close);
  root.addEventListener('click', (event) => {
    if (event.target.closest('[data-drawer-backdrop]')) close();
  });

  document.addEventListener('keydown', (event) => {
    if (!openState) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = [...panel.querySelectorAll(focusableSelector)].filter(node => node.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    const boundary = event.shiftKey ? first : last;
    if (active === boundary || !panel.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  });

  return {
    openProject,
    close,
    isOpen: () => openState,
  };
}
