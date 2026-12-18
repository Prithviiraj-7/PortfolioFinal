async function fetchResume(url, reportProgress) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Resume download failed');

  const length = Number(response.headers.get('Content-Length'));
  const encoding = response.headers.get('Content-Encoding');
  let file;
  if (Number.isFinite(length) && length > 0 && (!encoding || encoding === 'identity') && response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    reportProgress(0);
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        reportProgress(Math.min(.98, received / length));
      }
    } finally {
      reader.releaseLock();
    }
    file = new Blob(chunks, { type: 'application/pdf' });
  } else {
    file = await response.blob();
  }

  if (await file.slice(0, 5).text() !== '%PDF-') throw new Error('The resume is not a PDF');
  return file.type === 'application/pdf' ? file : new Blob([file], { type: 'application/pdf' });
}

function saveResume(file, filename) {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.hidden = true;
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

export function setupResumeDownloads() {
  const links = [...document.querySelectorAll('.resume-link[download]')];
  const status = document.querySelector('.resume-status');
  if (!links.length || !status || !window.fetch || !URL.createObjectURL) return;

  let busy = false;
  let resetTimer;
  let progress = null;
  let ringReady = false;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const wait = ms => new Promise(resolve => setTimeout(resolve, reducedMotion.matches ? 0 : ms));
  const labels = {
    idle: 'Download resume (PDF)',
    preparing: 'Preparing resume download',
    loading: 'Downloading resume (PDF)',
    finishing: 'Finishing resume download',
    success: 'Resume download started. Download resume again (PDF)',
    error: 'Retry download (resume PDF)'
  };

  function setState(state) {
    const label = state === 'error' ? 'Retry download' : 'Download resume';
    for (const link of links) {
      if (state === 'idle') {
        delete link.dataset.downloadState;
        link.removeAttribute('data-indeterminate');
        link.style.removeProperty('--resume-offset');
        link.style.removeProperty('--resume-angle');
      } else {
        link.dataset.downloadState = state;
      }
      link.setAttribute('aria-label', labels[state]);
      const labelElement = link.querySelector('.resume-label');
      if (labelElement.textContent !== label) labelElement.textContent = label;
    }
  }

  function showProgress(value) {
    progress = value;
    if (!ringReady) return;
    for (const link of links) {
      link.toggleAttribute('data-indeterminate', value === null);
      link.style.setProperty('--resume-offset', String(1 - (value ?? 0)));
      link.style.setProperty('--resume-angle', `${(value ?? 0) * 360}deg`);
    }
  }

  for (const link of links) {
    link.addEventListener('click', async event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
          event.altKey || event.shiftKey) return;
      event.preventDefault();
      if (busy) return;
      busy = true;
      clearTimeout(resetTimer);
      progress = null;
      ringReady = false;
      for (const item of links) {
        item.setAttribute('aria-busy', 'true');
        item.style.setProperty('--resume-offset', '1');
        item.style.setProperty('--resume-angle', '0deg');
        item.removeAttribute('data-indeterminate');
      }
      status.textContent = 'Preparing resume download.';
      setState('preparing');

      const revealRing = wait(260).then(() => {
        ringReady = true;
        setState('loading');
        showProgress(progress);
      });

      try {
        const file = await fetchResume(link.href, showProgress);
        saveResume(file, link.download);
        await revealRing;
        setState('finishing');
        showProgress(1);
        await wait(460);
        setState('success');
        status.textContent = 'Resume download started.';
        resetTimer = setTimeout(() => {
          setState('idle');
          status.textContent = '';
        }, 1500);
      } catch {
        await revealRing;
        setState('error');
        status.textContent = 'Resume download failed. Please try again.';
      } finally {
        busy = false;
        for (const item of links) item.removeAttribute('aria-busy');
      }
    });
  }
}
