(() => {
  if (typeof HTMLDialogElement === 'undefined' || !HTMLDialogElement.prototype.showModal) return;
  const container = document.querySelector('.about-sections');
  if (!container) return;
  const dialogs = new Map();
  container.querySelectorAll('.about-section').forEach(section => {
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
    close.textContent = '閉じる';
    close.autofocus = true;
    close.addEventListener('click', () => dialog.close());
    dialog.append(close, detail);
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
