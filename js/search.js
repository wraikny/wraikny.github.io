(() => {
  const normalize = value => value.normalize('NFKC').toLowerCase().trim();
  const fieldOptions = [
    ['tag', 'tag'], ['title', 'heading'], ['description', 'align-left'],
    ['status', 'circle-dot'], ['body', 'file-lines'], ['since', 'calendar-plus'], ['until', 'calendar-minus']
  ];
  const fields = [...fieldOptions.map(([field]) => field), 'desc'];
  const quote = value => /[\s():"\\]/.test(value) ? JSON.stringify(value) : value;

  function tokenize(source, tolerant = false) {
    const tokens = [];
    let i = 0;
    while (i < source.length) {
      if (/\s/.test(source[i])) { i++; continue; }
      const start = i;
      if ('()'.includes(source[i])) { tokens.push({ type: source[i], start, end: ++i }); continue; }
      let value = '', quoted = false, hasQuote = false;
      while (i < source.length && (quoted || !/[\s()]/.test(source[i]))) {
        const ch = source[i++];
        if (ch === '"') { quoted = !quoted; hasQuote = true; }
        else if (ch === '\\' && quoted && i < source.length) value += source[i++];
        else value += ch;
      }
      if (quoted && !tolerant) throw new Error('ダブルクォートが閉じられていません。');
      const type = !hasQuote && /^(AND|OR)$/i.test(value) ? value.toUpperCase() : 'term';
      tokens.push({ type, value, raw: source.slice(start, i), start, end: i });
    }
    return tokens;
  }

  function parseQuery(source, omittedRange = null) {
    // Replace the edited token before lexing, including an unfinished quoted value.
    if (omittedRange) source = source.slice(0, omittedRange.start) + 'tag:__omitted__' + source.slice(omittedRange.end);
    const tokens = tokenize(source);
    const combine = (type, left, right) => left && right ? { type, left, right } : left || right;
    let i = 0;
    if (!tokens.length) return null;
    const term = () => {
      const token = tokens[i++];
      if (!token) throw new Error('演算子の後に検索条件が必要です。');
      if (token.type === '(') {
        // Also accept `(AND ... OR ...)` as used in the query specification.
        if (tokens[i]?.type === 'AND') i++;
        const node = or();
        if (tokens[i++]?.type !== ')') throw new Error('閉じ括弧が必要です。');
        return node;
      }
      if (token.type !== 'term') throw new Error('検索条件の位置に演算子または閉じ括弧があります。');
      if (omittedRange && token.start === omittedRange.start) return null;
      const colon = /^[a-z]+:/i.test(token.raw) ? token.value.indexOf(':') : -1;
      const field = colon < 0 ? null : token.value.slice(0, colon).toLowerCase();
      const value = colon < 0 ? token.value : token.value.slice(colon + 1);
      if (field !== null && !fields.includes(field)) throw new Error(`不明なフィールド: ${field}`);
      if (!value.trim()) throw new Error(`${field}: の後に値が必要です。`);
      if (field === 'since' || field === 'until') {
        const date = new Date(`${value}T00:00:00Z`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.valueOf())
            || date.toISOString().slice(0, 10) !== value) throw new Error(`${field}: は有効な日付（YYYY-MM-DD）で指定してください。`);
      }
      return { type: 'term', field, value: normalize(value), raw: token.raw };
    };
    const and = () => {
      let node = term();
      while (i < tokens.length && !['OR', ')'].includes(tokens[i].type)) {
        if (tokens[i].type === 'AND') i++;
        node = combine('and', node, term());
      }
      return node;
    };
    const or = () => {
      let node = and();
      while (tokens[i]?.type === 'OR') { i++; node = combine('or', node, and()); }
      return node;
    };
    const tree = or();
    if (i !== tokens.length) throw new Error('対応する開き括弧がありません。');
    return tree;
  }

  function matches(entry, node) {
    if (!node) return true;
    if (node.type === 'and') return matches(entry, node.left) && matches(entry, node.right);
    if (node.type === 'or') return matches(entry, node.left) || matches(entry, node.right);
    const { field, value } = node;
    if (field === 'since') return Boolean(entry.published) && entry.published >= value;
    if (field === 'until') return Boolean(entry.published) && entry.published <= value;
    if (field === 'tag') return entry.tags.some(tag => normalize(tag) === value);
    if (field === 'status') return normalize(entry.status) === value;
    if (field === 'title') return normalize(entry.title).includes(value);
    if (field === 'description' || field === 'desc') return normalize(entry.description).includes(value);
    if (field === 'body') return normalize(entry.body).includes(value);
    return [entry.title, entry.description, entry.body, ...entry.tags, entry.status].some(text => normalize(text).includes(value));
  }

  function suggestions(source, caret, entries, limit = 20) {
    const token = tokenize(source, true).find(token => token.type === 'term' && token.start <= caret && caret <= token.end);
    const start = token?.start ?? caret, end = token?.end ?? caret;
    const prefix = source.slice(start, caret), colon = prefix.indexOf(':');
    const options = [];
    const countMatches = tree => {
      const available = node => {
        if (!node) return true;
        if (node.type !== 'term') return available(node.left) && available(node.right);
        const keys = node.field === 'tag' ? ['tags'] : node.field === 'desc' ? ['description']
          : ['since', 'until'].includes(node.field) ? ['published']
          : node.field ? [node.field] : ['title', 'description', 'body', 'tags', 'status'];
        return entries.every(entry => keys.every(key => entry[key] !== undefined));
      };
      return available(tree) ? entries.filter(entry => matches(entry, tree)).length : '?';
    };
    const safelyCount = parse => { try { return countMatches(parse()); } catch { return '?'; } };
    if (colon < 0) {
      for (const [field, icon] of fieldOptions) {
        if (field.startsWith(normalize(prefix))) options.push({ label: field[0].toUpperCase() + field.slice(1), icon, value: `${field}:` });
      }
    } else {
      const field = prefix.slice(0, colon).toLowerCase();
      if (['title', 'description', 'desc', 'body'].includes(field)) return [];
      const valuePrefix = normalize(prefix.slice(colon + 1).replace(/^"/, ''));
      const counts = new Map();
      entries.forEach(entry => {
        const values = field === 'tag' ? [...new Set(entry.tags)] : field === 'status' ? [entry.status]
          : ['since', 'until'].includes(field) ? [entry.published] : [];
        values.filter(Boolean).forEach(value => counts.set(value, (counts.get(value) || 0) + 1));
      });
      const values = [...counts].filter(([value]) => normalize(value).startsWith(valuePrefix));
      values.sort((a, b) => field === 'tag' ? b[1] - a[1] || a[0].localeCompare(b[0]) : a[0].localeCompare(b[0]));
      const before = ['tag', 'status'].includes(field)
        ? safelyCount(() => parseQuery(source, { start, end })) : null;
      values.slice(0, limit).forEach(([value, count]) => {
        const replacement = `${field}:${quote(value)} `;
        options.push({
          label: value,
          count: before === null ? count : `${before} → ${safelyCount(() => parseQuery(source.slice(0, start) + replacement + source.slice(end)))}`,
          icon: fieldOptions.find(([name]) => name === field)?.[1], value: replacement
        });
      });
    }
    return options.map(option => ({ ...option, start, end }));
  }

  function applySuggestion(source, suggestion) {
    return { value: source.slice(0, suggestion.start) + suggestion.value + source.slice(suggestion.end),
      caret: suggestion.start + suggestion.value.length };
  }

  function appendField(source, field) {
    const trimmed = source.trimEnd();
    return /(?:^|\s)[a-z]+:$/i.test(trimmed)
      ? trimmed.replace(/[a-z]+:$/i, `${field}:`)
      : trimmed + (trimmed ? ' ' : '') + `${field}:`;
  }

  function selectedTags(node) {
    if (!node) return [];
    if (node.type === 'term') return node.field === 'tag' ? [node.value] : [];
    return [...new Set([...selectedTags(node.left), ...selectedTags(node.right)])];
  }

  function dateValues(node) {
    if (!node) return { since: '', until: '' };
    if (node.type === 'term') return { since: node.field === 'since' ? node.value : '', until: node.field === 'until' ? node.value : '' };
    const left = dateValues(node.left), right = dateValues(node.right);
    return { since: right.since || left.since, until: right.until || left.until };
  }

  function replaceDates(source, since, until) {
    const removeDates = node => {
      if (!node || node.type === 'term') return node && ['since', 'until'].includes(node.field) ? null : node;
      const left = removeDates(node.left), right = removeDates(node.right);
      return left && right ? { ...node, left, right } : left || right;
    };
    let tree = removeDates(parseQuery(source));
    for (const [field, value] of [['since', since], ['until', until]]) {
      if (!value) continue;
      const condition = parseQuery(field + ':' + value);
      tree = tree ? { type: 'and', left: tree, right: condition } : condition;
    }
    const render = node => !node ? '' : node.type === 'term' ? node.raw
      : '(' + render(node.left) + (node.type === 'and' ? ' AND ' : ' OR ') + render(node.right) + ')';
    return render(tree);
  }

  function highlightTags(originalTags, selected) {
    const ranks = new Map(selected.map((tag, index) => [tag, index]));
    originalTags.forEach(tag => tag.classList.toggle('search-selected-tag', ranks.has(normalize(tag.textContent))));
    const container = originalTags[0]?.parentNode;
    if (!container) return;
    [...originalTags].sort((a, b) =>
      (ranks.get(normalize(a.textContent)) ?? Number.MAX_SAFE_INTEGER) - (ranks.get(normalize(b.textContent)) ?? Number.MAX_SAFE_INTEGER)
    ).forEach(tag => container.appendChild(tag));
  }

  function visibleFilterCount(widths, available, moreWidth) {
    if (widths.reduce((sum, width) => sum + width, 0) <= available) return widths.length;
    let used = moreWidth + 2, count = 0;
    for (const width of widths) {
      if (used + width > available) break;
      used += width; count++;
    }
    return count;
  }

  function installFilterOverflow(root, onOpen) {
    const bar = root.querySelector('.search-filter-buttons');
    const more = root.querySelector('#search-overflow-toggle');
    const panel = root.querySelector('#search-overflow-panel');
    if (!bar || !more || !panel) return;
    const buttons = [...bar.children].filter(button => button !== more);
    let widths = [], moreWidth = 0, count = -1;
    const close = () => { panel.hidden = true; more.setAttribute('aria-expanded', 'false'); };
    const layout = available => {
      const next = visibleFilterCount(widths, available, moreWidth);
      if (next === count) return;
      const focused = document.activeElement;
      close();
      buttons.forEach((button, index) => {
        button.classList.toggle('search-bar-last', next === buttons.length && index === next - 1);
        if (index < next) bar.insertBefore(button, more);
        else panel.appendChild(button);
      });
      more.hidden = next === buttons.length;
      if (buttons.includes(focused)) (buttons.indexOf(focused) < next ? focused : more).focus();
      else if (focused === more && more.hidden) buttons[buttons.length - 1]?.focus();
      count = next;
    };
    const measure = () => {
      buttons.forEach(button => bar.insertBefore(button, more));
      more.hidden = false;
      widths = buttons.map(button => button.getBoundingClientRect().width);
      moreWidth = more.getBoundingClientRect().width;
      count = -1;
      layout(bar.getBoundingClientRect().width);
    };
    more.addEventListener('click', () => {
      const open = panel.hidden;
      close();
      if (open) {
        onOpen(); panel.hidden = false; more.setAttribute('aria-expanded', 'true');
        panel.children[0]?.focus();
      }
    });
    panel.addEventListener('click', event => { if (event.target.closest('button')) close(); });
    panel.addEventListener('keydown', event => {
      if (event.key === 'Escape') { close(); more.focus(); }
    });
    measure();
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(entries => layout(entries[0].contentRect.width)).observe(bar);
    } else {
      let scheduled = false;
      window.addEventListener?.('resize', () => {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => { scheduled = false; layout(bar.getBoundingClientRect().width); });
      });
    }
    // Font loading may change button widths; measure once after fonts settle.
    document.fonts?.ready.then(measure);
  }

  function optionElement(option, tag = 'div') {
    const item = document.createElement(tag);
    if (tag === 'button') item.type = 'button';
    const icon = document.createElement('i');
    icon.className = 'fas fa-' + option.icon;
    icon.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'search-suggestion-label';
    label.textContent = option.label;
    item.appendChild(icon);
    item.appendChild(label);
    if (option.count !== undefined) {
      const amount = document.createElement('span');
      amount.className = 'search-suggestion-count';
      amount.textContent = String(option.count);
      item.appendChild(amount);
    }
    return item;
  }

  // Shared by the header and the dedicated search page.
  function attachCompletion(input, list, getEntries, onEdit) {
    let options = [], selected = -1, composing = false;
    const close = () => {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      selected = -1;
    };
    const accept = index => {
      const result = applySuggestion(input.value, options[index]);
      input.value = result.value;
      input.focus();
      input.setSelectionRange(result.caret, result.caret);
      onEdit();
      complete();
    };
    const complete = () => {
      options = suggestions(input.value, input.selectionStart ?? input.value.length, getEntries());
      list.replaceChildren();
      close();
      options.forEach((option, index) => {
        const item = optionElement(option);
        item.id = list.id + '-option-' + index;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', 'false');
        item.addEventListener('pointerdown', event => event.preventDefault());
        item.addEventListener('mousedown', event => event.preventDefault());
        item.addEventListener('click', () => accept(index));
        list.appendChild(item);
      });
      list.hidden = !options.length;
      input.setAttribute('aria-expanded', String(Boolean(options.length)));
    };
    const select = index => {
      selected = index;
      [...list.children].forEach((item, i) => item.setAttribute('aria-selected', String(i === selected)));
      input.setAttribute('aria-activedescendant', list.children[selected].id);
      list.children[selected].scrollIntoView({ block: 'nearest' });
    };
    input.addEventListener('input', () => { if (!composing) { onEdit(); complete(); } });
    input.addEventListener('compositionstart', () => { composing = true; close(); });
    input.addEventListener('compositionend', () => { composing = false; onEdit(); complete(); });
    input.addEventListener('focus', complete);
    input.addEventListener('click', complete);
    input.addEventListener('keyup', event => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) complete(); });
    input.addEventListener('blur', () => setTimeout(close, 0));
    input.addEventListener('keydown', event => {
      if (composing || event.isComposing) return;
      if (event.key === 'Escape') { close(); return; }
      if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
        if (list.hidden) complete();
        if (options.length) {
          event.preventDefault();
          select(selected < 0 ? (event.key === 'ArrowDown' ? 0 : options.length - 1)
            : (selected + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
        }
      } else if (event.key === 'Enter' && !list.hidden && selected >= 0) {
        event.preventDefault(); accept(selected);
      } else if (event.key === 'Tab') close();
    });
    return { complete, close };
  }

  if (typeof module === 'object' && module.exports) module.exports = { parseQuery, matches, suggestions, applySuggestion, appendField, selectedTags, highlightTags, dateValues, replaceDates, visibleFilterCount, installFilterOverflow };
  if (typeof document === 'undefined') return;
  const initialQuery = new URLSearchParams(window.location.search).get('q') || '';

  const header = document.querySelector('.navbar-search');
  if (header) {
    const input = header.querySelector('input');
    const list = header.querySelector('[role="listbox"]');
    input.value = initialQuery;
    let entries = [], loading;
    const completion = attachCompletion(input, list, () => entries, () => {});
    // Field names work immediately; load only public tag/status/date metadata on focus.
    input.addEventListener('focus', () => {
      completion.complete();
      if (!loading) {
        loading = fetch('/search-suggestions.json')
          .then(response => { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); })
          .then(data => { entries = data; if (document.activeElement === input) completion.complete(); })
          .catch(error => console.warn('Search value suggestions could not be loaded.', error));
      }
    });
    header.addEventListener('submit', () => completion.close());
  }

  const root = document.querySelector('.site-search');
  if (!root) return;
  const form = root.querySelector('form'), input = root.querySelector('#search-query');
  const list = root.querySelector('#search-suggestions'), error = root.querySelector('#search-error');
  const count = root.querySelector('.search-count'), empty = root.querySelector('.search-empty');
  const valueMenu = root.querySelector('#search-value-menu');
  const menuButtons = [...root.querySelectorAll('[data-search-menu]')];
  const dateToggle = root.querySelector('#search-date-toggle'), datePanel = root.querySelector('#search-date-panel');
  const sinceInput = root.querySelector('#search-since'), untilInput = root.querySelector('#search-until');
  const entries = [...root.querySelectorAll('.search-result')].map(element => ({
    element, title: element.dataset.searchTitle, description: element.dataset.searchDescription,
    body: element.dataset.searchBody,
    tags: element.dataset.searchTags.split(',').filter(Boolean), status: element.dataset.searchStatus,
    published: element.dataset.searchPublished,
    tagElements: [...element.querySelectorAll('.media-content > .tags > .tag')]
  }));
  const preview = root.querySelector('#search-preview');
  const previewCount = root.querySelector('#search-preview-count');
  const submitButton = root.querySelector('.page-search-submit');
  const resetButton = root.querySelector('.search-query-reset');
  const previewTitle = root.querySelector('#search-preview-title');
  const syncReset = () => { resetButton.hidden = input.value.length === 0; };
  input.addEventListener('input', syncReset);
  let confirmedQuery = '', previewVersion = 0;
  const evaluate = query => {
    const tree = parseQuery(query);
    return { tree, hits: entries.filter(entry => matches(entry, tree)) };
  };
  const syncDates = tree => {
    const dates = dateValues(tree);
    sinceInput.value = dates.since; untilInput.value = dates.until;
    sinceInput.max = dates.until; untilInput.min = dates.since;
  };
  const previewError = message => {
    previewTitle.hidden = false;
    preview.hidden = false;
    preview.setAttribute('aria-busy', 'false');
    error.textContent = message; error.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    submitButton.disabled = true;
    previewCount.textContent = '';
  };
  const renderPreview = query => {
    try {
      const { tree, hits } = evaluate(query);
      error.hidden = true; input.removeAttribute('aria-invalid');
      previewTitle.hidden = true;
      submitButton.disabled = false;
      syncDates(tree);
      previewCount.textContent = hits.length + '件（未確定）';
      preview.hidden = false;
      preview.setAttribute('aria-busy', 'false');
    } catch (exception) { previewError(exception.message); }
  };
  const queuePreview = () => {
    syncReset();
    previewTitle.hidden = true;
    const version = ++previewVersion, query = input.value;
    error.hidden = true; input.removeAttribute('aria-invalid');
    preview.hidden = query === confirmedQuery;
    if (preview.hidden) { submitButton.disabled = false; return; }
    preview.setAttribute('aria-busy', 'true');
    previewCount.textContent = '検索中…';
    setTimeout(() => {
      if (version === previewVersion && query === input.value) renderPreview(query);
    }, 180);
  };
  const confirm = (updateAddress = true) => {
    syncReset();
    ++previewVersion;
    try {
      const { tree, hits } = evaluate(input.value);
      const hitSet = new Set(hits), tags = selectedTags(tree);
      entries.forEach(entry => {
        entry.element.hidden = !hitSet.has(entry);
        highlightTags(entry.tagElements, tags);
      });
      count.textContent = hits.length + ' / ' + entries.length;
      empty.hidden = hits.length !== 0;
      confirmedQuery = input.value;
      if (header) header.querySelector('input').value = confirmedQuery;
      syncDates(tree);
      error.hidden = true; input.removeAttribute('aria-invalid');
      submitButton.disabled = false;
      preview.hidden = true;
      preview.setAttribute('aria-busy', 'false');
      if (updateAddress && window.history?.replaceState) {
        const params = new URLSearchParams(window.location.search);
        if (confirmedQuery) params.set('q', confirmedQuery); else params.delete('q');
        const query = params.toString();
        window.history.replaceState(null, '', (window.location.pathname || '/search/') + (query ? '?' + query : '') + (window.location.hash || ''));
      }
    } catch (exception) { previewError(exception.message); }
  };
  const completion = attachCompletion(input, list, () => entries, queuePreview);
  form.addEventListener('submit', event => { event.preventDefault(); confirm(); completion.close(); });
  resetButton.addEventListener('click', () => {
    input.value = '';
    input.focus(); input.setSelectionRange(0, 0);
    queuePreview(); completion.close(); closeMenu(); closeDates();
  });
  root.querySelectorAll('[data-search-field]').forEach(button => {
    button.addEventListener('click', () => {
      input.value = appendField(input.value, button.dataset.searchField);
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
      queuePreview();
      completion.complete();
    });
  });
  const closeMenu = () => {
    valueMenu.hidden = true;
    menuButtons.forEach(button => button.setAttribute('aria-expanded', 'false'));
  };
  const closeDates = () => { datePanel.hidden = true; dateToggle.setAttribute('aria-expanded', 'false'); };
  menuButtons.forEach(button => button.addEventListener('click', () => {
    const wasOpen = button.getAttribute('aria-expanded') === 'true';
    closeMenu(); closeDates(); completion.close();
    if (wasOpen) return;
    valueMenu.replaceChildren();
    const field = button.dataset.searchMenu;
    const source = appendField(input.value, field);
    suggestions(source, source.length, entries, Infinity).forEach(option => {
      const item = optionElement(option, 'button');
      item.className = 'search-menu-option';
      item.addEventListener('click', () => {
        input.value = applySuggestion(source, option).value;
        queuePreview(); closeMenu();
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
        completion.close();
      });
      valueMenu.appendChild(item);
    });
    valueMenu.hidden = false;
    button.setAttribute('aria-expanded', 'true');
    valueMenu.children[0]?.focus();
  }));
  valueMenu.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      const button = menuButtons.find(button => button.getAttribute('aria-expanded') === 'true');
      closeMenu(); button?.focus();
    } else if (['ArrowDown', 'ArrowUp'].includes(event.key) && valueMenu.children.length) {
      event.preventDefault();
      const children = [...valueMenu.children];
      const index = children.indexOf(document.activeElement);
      children[(index + (event.key === 'ArrowDown' ? 1 : children.length - 1)) % children.length].focus();
    }
  });
  dateToggle.addEventListener('click', () => {
    const wasOpen = !datePanel.hidden;
    closeDates(); closeMenu(); completion.close();
    if (!wasOpen) { datePanel.hidden = false; dateToggle.setAttribute('aria-expanded', 'true'); sinceInput.focus(); }
  });
  const updateDates = () => {
    try {
      if (sinceInput.value && untilInput.value && sinceInput.value > untilInput.value) throw new Error('終了日は開始日以降の日付を選択してください。');
      input.value = replaceDates(input.value, sinceInput.value, untilInput.value);
      queuePreview(); completion.close();
    } catch (exception) { ++previewVersion; previewError(exception.message); }
  };
  sinceInput.addEventListener('change', updateDates);
  untilInput.addEventListener('change', updateDates);
  datePanel.addEventListener('keydown', event => { if (event.key === 'Escape') { closeDates(); dateToggle.focus(); } });
  input.value = initialQuery;
  count.textContent = entries.length + ' / ' + entries.length;
  confirm(false);
  form.hidden = false;
  installFilterOverflow(root, () => { closeMenu(); closeDates(); completion.close(); });
})();
