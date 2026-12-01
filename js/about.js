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
    const text = detail.querySelector('.content').textContent.replace(/\s+/g, ' ').trim();
    const chars = Array.from(text);
    button.querySelector('.about-card-preview').textContent = chars.slice(0, 160).join('') + (chars.length > 160 ? '…' : '');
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
      container.querySelectorAll('dialog[open]').forEach(other => {
        if (other !== dialog) other.close();
      });
      if (!dialog.open) dialog.showModal();
      document.documentElement.classList.add('about-modal-open');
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
        button.focus({ preventScroll: true });
      }
    });
    dialogs.set(section.id, open);
    button.hidden = false;
  });
  container.classList.add('about-enhanced');
  const previews = JSON.parse(document.getElementById('skill-previews').textContent);
  container.querySelectorAll('.skill-detail-link').forEach(link => {
    const row = link.closest('tr');
    const dialog = link.closest('dialog');
    if (!row || !dialog) return;
    row.classList.add('skill-linked-row');
    row.addEventListener('click', event => {
      if (!event.target.closest('a, button') && !window.getSelection().toString()) link.click();
    });
    const data = previews[link.getAttribute('href')];
    if (!data) return;
    const preview = document.createElement('div');
    preview.className = 'skill-preview';
    preview.id = `skill-preview-${container.querySelectorAll('.skill-preview').length}`;
    preview.setAttribute('role', 'tooltip');
    preview.setAttribute('popover', 'manual');
    preview.hidden = true;
    if (data.thumbnail) {
      const image = document.createElement('img');
      image.src = data.thumbnail;
      image.alt = '';
      image.loading = 'lazy';
      preview.append(image);
    }
    const title = document.createElement('strong');
    title.textContent = data.title;
    const summary = document.createElement('p');
    summary.textContent = data.summary;
    preview.append(title, summary);
    dialog.append(preview);
    let timer;
    let dismissed = false;
    const hide = () => {
      clearTimeout(timer);
      if (preview.hidePopover) preview.hidePopover();
      preview.hidden = true;
      link.removeAttribute('aria-describedby');
    };
    const show = () => {
      clearTimeout(timer);
      if (dismissed || !dialog.open) return;
      dialog.querySelectorAll('.skill-preview').forEach(other => {
        if (other !== preview) {
          if (other.hidePopover) other.hidePopover();
          other.hidden = true;
        }
      });
      preview.hidden = false;
      if (preview.showPopover) preview.showPopover();
      link.setAttribute('aria-describedby', preview.id);
      const rect = row.getBoundingClientRect();
      const box = preview.getBoundingClientRect();
      preview.style.left = `${Math.max(12, Math.min(rect.left, innerWidth - box.width - 12))}px`;
      preview.style.top = `${rect.bottom + box.height + 8 < innerHeight ? rect.bottom + 8 : Math.max(12, rect.top - box.height - 8)}px`;
    };
    const scheduleHide = () => { clearTimeout(timer); timer = setTimeout(hide, 180); };
    row.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'mouse') return;
      dismissed = false;
      clearTimeout(timer);
      timer = setTimeout(show, 250);
    });
    row.addEventListener('pointerleave', scheduleHide);
    preview.addEventListener('pointerenter', () => clearTimeout(timer));
    preview.addEventListener('pointerleave', scheduleHide);
    link.addEventListener('focus', () => {
      dismissed = false;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (document.activeElement === link) show();
      }));
    });
    link.addEventListener('blur', hide);
    dialog.addEventListener('scroll', hide);
    dialog.addEventListener('close', hide);
    window.addEventListener('resize', hide);
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !preview.hidden) {
        event.preventDefault();
        event.stopPropagation();
        dismissed = true;
        hide();
      }
    });
    dialog.addEventListener('cancel', event => {
      if (!preview.hidden) {
        event.preventDefault();
        dismissed = true;
        hide();
      }
    });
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
