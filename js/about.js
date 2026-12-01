(() => {
  if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
  const container = document.querySelector('.about-sections');
  if (!container) return;
  const dialogs = new Map();
  container.querySelectorAll('.about-section:not(.about-profile)').forEach(section => {
    const button = section.querySelector('.about-card');
    const detail = section.querySelector('.about-detail');
    const dialog = document.createElement('dialog');
    dialog.className = 'about-dialog';
    dialog.id = `${section.id}-dialog`;
    dialog.setAttribute('aria-labelledby', detail.querySelector('h2').id);
    button.setAttribute('aria-controls', dialog.id);
    const previewText = button.querySelector('.about-card-preview');
    if (!previewText.textContent.trim()) {
      const text = detail.querySelector('.content').textContent.replace(/\s+/g, ' ').trim();
      const chars = Array.from(text);
      previewText.textContent = chars.slice(0, 160).join('') + (chars.length > 160 ? '…' : '');
    }
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'button about-dialog-close';
    close.setAttribute('aria-label', '閉じる');
    close.title = '閉じる';
    const closeIcon = document.createElement('i');
    closeIcon.className = 'fas fa-times';
    closeIcon.setAttribute('aria-hidden', 'true');
    close.append(closeIcon);
    close.autofocus = true;
    close.addEventListener('click', () => dialog.close());
    const header = document.createElement('div');
    header.className = 'about-dialog-header';
    header.append(detail.querySelector('h2'), close);
    dialog.append(header, detail);
    section.append(dialog);
    const open = () => {
      const root = document.documentElement;
      if (!root.classList.contains('about-modal-open')) {
        root.style.setProperty('--about-scrollbar-width', `${innerWidth - root.clientWidth}px`);
        root.classList.add('about-modal-open');
      }
      container.querySelectorAll('dialog[open]').forEach(other => {
        if (other !== dialog) other.close();
      });
      if (!dialog.open) dialog.showModal();
      dialog.dispatchEvent(new Event('about:open'));
    };
    button.addEventListener('click', open);
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const focusable = [...dialog.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
        .filter(element => !element.disabled && element.tabIndex >= 0 && element.getClientRects().length);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    dialog.addEventListener('click', event => {
      const rect = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (!container.querySelector('dialog[open]')) {
        document.documentElement.classList.remove('about-modal-open');
        document.documentElement.style.removeProperty('--about-scrollbar-width');
        button.focus({ preventScroll: true });
      }
    });
    dialogs.set(section.id, open);
    button.hidden = false;
  });
  container.classList.add('about-enhanced');
  const previewPaths = JSON.parse(document.getElementById('skill-preview-paths').textContent);
  const fragments = new Map();
  const loadFragment = path => {
    if (!fragments.has(path)) {
      const request = fetch(path, { credentials: 'same-origin' })
        .then(response => {
          if (!response.ok) throw new Error(`Preview HTTP ${response.status}`);
          return response.text();
        })
        .catch(error => { fragments.delete(path); throw error; });
      fragments.set(path, request);
    }
    return fragments.get(path);
  };
  container.querySelectorAll('dialog').forEach(dialog => {
    const links = [...dialog.querySelectorAll('.skill-detail-link')];
    if (!links.length) return;
    // Keep one ordinary overlay in the dialog. Repeated top-layer changes also
    // repaint the blurred backdrop and can flash the whole page in Chromium.
    const preview = document.createElement('div');
    preview.className = 'skill-preview';
    preview.id = `${dialog.id}-preview`;
    preview.setAttribute('role', 'tooltip');
    preview.hidden = true;
    dialog.append(preview);
    let showTimer;
    let hideTimer;
    let serial = 0;
    let activeLink;
    let renderedPath;
    let dismissedLink;
    const hide = () => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
      showTimer = undefined;
      hideTimer = undefined;
      serial++;
      preview.hidden = true;
      if (activeLink) activeLink.removeAttribute('aria-describedby');
      activeLink = undefined;
    };
    const show = async (row, link, token) => {
      const path = previewPaths[link.getAttribute('href')];
      if (!path || !dialog.open || dismissedLink === link || token !== serial) return;
      try {
        const html = await loadFragment(path);
        if (!dialog.open || token !== serial || dismissedLink === link) return;
        const rect = row.getBoundingClientRect();
        const bounds = dialog.getBoundingClientRect();
        if (rect.bottom <= Math.max(0, bounds.top) || rect.top >= Math.min(innerHeight, bounds.bottom)) return;
        if (renderedPath !== path) {
          const template = document.createElement('template');
          template.innerHTML = html;
          preview.replaceChildren(template.content.cloneNode(true));
          renderedPath = path;
        }
        if (activeLink && activeLink !== link) activeLink.removeAttribute('aria-describedby');
        activeLink = link;
        // Measure invisibly, then reveal only at the final position. Images have
        // a reserved frame so their later decode cannot move the popup.
        preview.style.visibility = 'hidden';
        preview.hidden = false;
        const box = preview.getBoundingClientRect();
        preview.style.left = `${Math.max(12, Math.min(rect.left, innerWidth - box.width - 12))}px`;
        preview.style.top = `${rect.bottom + box.height + 8 < innerHeight ? rect.bottom + 8 : Math.max(12, rect.top - box.height - 8)}px`;
        preview.style.visibility = 'visible';
        link.setAttribute('aria-describedby', preview.id);
      } catch {
        if (token === serial) hide(); // The normal detail link remains usable.
      }
    };
    const scheduleShow = (row, link, delay) => {
      clearTimeout(showTimer);
      clearTimeout(hideTimer);
      const token = ++serial;
      if (activeLink && activeLink !== link) {
        activeLink.removeAttribute('aria-describedby');
        preview.hidden = true;
      }
      showTimer = setTimeout(() => { showTimer = undefined; show(row, link, token); }, delay);
    };
    const scheduleHide = () => { clearTimeout(hideTimer); hideTimer = setTimeout(hide, 180); };
    links.forEach(link => {
      const row = link.closest('tr');
      if (!row) return;
      row.classList.add('skill-linked-row');
      row.addEventListener('click', event => {
        if (!event.target.closest('a, button') && !event.ctrlKey && !event.metaKey && !event.shiftKey && !window.getSelection().toString()) link.click();
      });
      row.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse') return;
        dismissedLink = undefined;
        scheduleShow(row, link, 250);
      });
      row.addEventListener('pointerleave', scheduleHide);
      link.addEventListener('focus', () => {
        dismissedLink = undefined;
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (document.activeElement === link) scheduleShow(row, link, 180);
        }));
      });
      link.addEventListener('blur', hide);
    });
    dialog.addEventListener('about:open', () => {
      links.forEach(link => {
        const path = previewPaths[link.getAttribute('href')];
        if (path) loadFragment(path).catch(() => {});
      });
    });
    preview.addEventListener('pointerenter', () => clearTimeout(hideTimer));
    preview.addEventListener('pointerleave', scheduleHide);
    dialog.addEventListener('scroll', () => { if (!preview.hidden) hide(); });
    dialog.addEventListener('close', hide);
    window.addEventListener('resize', hide);
    const dismiss = event => {
      if (!preview.hidden || showTimer) {
        event.preventDefault();
        event.stopPropagation();
        dismissedLink = activeLink || document.activeElement;
        hide();
      }
    };
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') dismiss(event); });
    dialog.addEventListener('cancel', dismiss);
  });
  const openHash = () => {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const target = document.getElementById(id);
    const parentDialog = target && target.closest('dialog');
    const open = dialogs.get(id) || (parentDialog && dialogs.get(parentDialog.parentElement.id));
    if (open) {
      open();
      if (parentDialog) target.scrollIntoView({ block: 'start' });
    }
  };
  window.addEventListener('hashchange', openHash);
  openHash();
})();
