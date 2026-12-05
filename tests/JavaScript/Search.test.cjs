const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const { parseQuery, matches, suggestions, applySuggestion, appendField, selectedTags, highlightTags, dateValues, replaceDates, visibleFilterCount, installFilterOverflow } = require('../../js/search.js');
const work = { title: 'Hoge shader', description: '透明な glass', body: '本文だけの vector calculation', tags: ['work'], status: 'active', published: '2020-02-29' };
const article = { title: 'Hoge article', description: 'text', body: '本文の news', tags: ['article'], status: 'none', published: '' };
const entries = [work, article, { ...work, title: 'Moonlit City Night', tags: ['game', 'work'], status: 'released' }];
const match = (entry, query) => matches(entry, parseQuery(query));

test('fields and unqualified text search the intended metadata', () => {
  assert.ok(match(work, 'ＨＯＧＥ glass'));
  assert.ok(match(work, 'title:hoge description:glass tag:work status:active'));
  assert.ok(match(work, 'desc:glass'));
  assert.ok(match(work, 'body:vector'));
  assert.ok(match(work, 'vector'));
  assert.ok(!match(work, 'title:vector'));
  assert.ok(!match(work, 'description:vector'));
  assert.ok(match(work, 'title:oge description:lass body:ector'));
  assert.throws(() => parseQuery('kw:hoge'));
  assert.ok(!match(work, 'title:glass'));
  assert.ok(!match(work, 'tag:wor'));
  assert.ok(match(article, 'status:none'));
  assert.ok(match(work, ''));
});
test('nested AND/OR, implicit AND, and leading group AND match the supplied example', () => {
  const query = 'hoge (AND (tag:work AND status:active) OR tag:article)';
  assert.ok(match(work, query));
  assert.ok(match(article, query));
  assert.ok(!match({ ...work, status: 'archived' }, query));
  assert.ok(!match({ ...article, title: 'other' }, query));
  assert.ok(match(article, 'tag:article OR tag:work AND status:released'));
  assert.ok(!match(work, '(tag:article OR tag:work) AND status:released'));
});
test('quoted phrases preserve parentheses, operators, colon and escaped quotes', () => {
  assert.ok(match(entries[2], 'title:"Moonlit City Night"'));
  assert.ok(match({ ...work, title: 'C#: (AND "OR")' }, 'title:"C#: (AND \\"OR\\")"'.replaceAll('\\\\', '\\')));
  assert.ok(match({ ...work, title: 'foo:bar' }, '"foo:bar"'));
});
test('date ranges include both endpoints and reject missing dates', () => {
  assert.ok(match(work, 'since:2020-02-29 until:2020-02-29'));
  assert.ok(!match(work, 'since:2020-03-01'));
  assert.ok(!match(work, 'until:2020-02-28'));
  assert.ok(!match(article, 'since:2000-01-01'));
});
test('malformed expressions and invalid dates report errors', () => {
  for (const query of ['(', '()', ')', 'a OR', 'AND a', 'a AND OR b', '(a', 'a)', 'tag:', 'oops:value', 'title:"open', 'since:2021-02-29', 'until:2020-13-01', 'since:2020-2-01']) {
    assert.throws(() => parseQuery(query), Error, query);
  }
});
test('empty input suggests fields and tags are ordered by frequency', () => {
  assert.deepEqual(suggestions('', 0, entries).slice(0, 4).map(s => s.label), ['Tag', 'Title', 'Description', 'Status']);
  const tags = suggestions('tag:', 4, entries);
  assert.equal(tags[0].label, 'work');
  assert.equal(tags[0].count, '3 → 2');
  assert.equal(tags[0].icon, 'tag');
  assert.equal(tags[0].value, 'tag:work ');
  assert.equal(suggestions('tag:g', 5, entries)[0].value, 'tag:game ');
});
test('completion replaces only the token at the caret and quotes values', () => {
  const query = 'tag:ga OR status:active';
  const suggestion = suggestions(query, 6, entries)[0];
  assert.equal(applySuggestion(query, suggestion).value, 'tag:game  OR status:active');
  for (const source of ['title:', 'title:Moon', 'description:', 'desc:', 'body:']) {
    assert.deepEqual(suggestions(source, source.length, entries), []);
  }
  assert.equal(suggestions('hoge (', 6, entries)[0].value, 'tag:');
  const quoted = suggestions('tag:', 4, [{ ...work, tags: ['two words'] }])[0];
  assert.equal(quoted.value, 'tag:"two words" ');
  assert.ok(suggestions('since:', 6, entries).some(s => s.value === 'since:2020-02-29 '));
});

test('candidate counts remove only the edited condition and preserve Boolean groups', () => {
  const count = (query, label, caret = query.length) => suggestions(query, caret, entries).find(s => s.label === label).count;
  assert.equal(count('status:active tag:', 'work'), '1 → 1');
  assert.equal(count('tag:article OR tag:', 'work'), '1 → 3');
  const nested = 'tag:article OR (tag:work AND status:)';
  assert.equal(count(nested, 'released', nested.indexOf('status:') + 7), '3 → 2');
  const middle = '(tag:ga OR tag:article) status:released';
  assert.equal(count(middle, 'game', 7), '0 → 1');
  assert.equal(count('tag:work status:', 'active'), '2 → 1');
  assert.equal(suggestions('tag:"two', 8, [{ ...work, tags: ['two words'] }])[0].count, '1 → 1');
  assert.equal(count('title: tag:', 'work'), '? → ?');
  assert.equal(count('(tag:', 'work'), '? → ?');
  const metadata = entries.map(({ tags, status, published }) => ({ tags, status, published }));
  const query = 'title:hoge OR tag:';
  assert.equal(suggestions(query, query.length, metadata)[0].count, '? → ?');
  assert.equal(suggestions('tag:', 4, metadata)[0].count, '3 → 2');
});

test('GUI field buttons append conditions or replace unfinished field prefixes', () => {
  assert.equal(appendField('', 'tag'), 'tag:');
  assert.equal(appendField('body:vector', 'status'), 'body:vector status:');
  assert.equal(appendField('tag:', 'title'), 'title:');
});

test('Date replaces old bounds while preserving other conditions and supports clearing', () => {
  const source = '(tag:work OR tag:article) since:2010-01-01 until:2025-01-01';
  const replaced = replaceDates(source, '2020-02-29', '2020-02-29');
  assert.ok(match(work, replaced));
  assert.ok(!match(article, replaced));
  assert.deepEqual(dateValues(parseQuery(replaced)), { since: '2020-02-29', until: '2020-02-29' });
  const cleared = replaceDates(replaced, '', '');
  assert.ok(match(work, cleared));
  assert.ok(match(article, cleared));
  assert.equal(replaceDates('', '', ''), '');
  assert.throws(() => replaceDates('(', '2020-01-01', ''));
  assert.throws(() => replaceDates('', '2021-02-29', ''));
});

test('explicit query tags move first, highlight, and restore their original order on reset', () => {
  const selected = selectedTags(parseQuery('tag:WORK OR (tag:library AND tag:work)'));
  assert.deepEqual(selected, ['work', 'library']);
  assert.deepEqual(selectedTags(parseQuery('title:work OR "tag:work"')), []);
  const container = { children: [], appendChild(tag) { this.children = this.children.filter(child => child !== tag); this.children.push(tag); } };
  const tags = ['game', 'library', 'work', 'other'].map(textContent => {
    const classes = new Set();
    return { textContent, parentNode: container, classes, classList: { toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); } } };
  });
  container.children = [...tags];
  highlightTags(tags, selected);
  assert.deepEqual(container.children.map(tag => tag.textContent), ['work', 'library', 'game', 'other']);
  assert.ok(tags[2].classes.has('search-selected-tag'));
  assert.ok(!tags[0].classes.has('search-selected-tag'));
  highlightTags(tags, []);
  assert.deepEqual(container.children.map(tag => tag.textContent), ['game', 'library', 'work', 'other']);
  assert.ok(tags.every(tag => tag.classes.size === 0));
});

test('overflow reserves ellipsis space, moves controls, and restores original order', () => {
  assert.equal(visibleFilterCount([80, 90, 100], 270, 40), 3);
  assert.equal(visibleFilterCount([80, 90, 100], 220, 40), 2);
  assert.equal(visibleFilterCount([80, 90, 100], 110, 40), 0);
  assert.equal(visibleFilterCount([80, 90, 100], 0, 40), 0);
  const create = (width = 0) => ({
    children: [], hidden: false, events: {}, attrs: {}, classList: { toggle() {} },
    addEventListener(name, handler) { this.events[name] = handler; },
    setAttribute(name, value) { this.attrs[name] = value; },
    getBoundingClientRect() { return { width }; },
    insertBefore(child, anchor) {
      if (child.parent) child.parent.children = child.parent.children.filter(item => item !== child);
      child.parent = this; this.children.splice(this.children.indexOf(anchor), 0, child);
    },
    appendChild(child) {
      if (child.parent) child.parent.children = child.parent.children.filter(item => item !== child);
      child.parent = this; this.children.push(child);
    },
    focus() { global.document.activeElement = this; }
  });
  const bar = create(220), more = create(40), panel = create();
  const buttons = [80, 90, 100].map(create);
  [...buttons, more].forEach(button => bar.appendChild(button));
  const nodes = { '.search-filter-buttons': bar, '#search-overflow-toggle': more, '#search-overflow-panel': panel };
  const priorDocument = global.document, priorWindow = global.window, priorObserver = global.ResizeObserver;
  let resize, opened = 0;
  try {
    global.document = { activeElement: null };
    global.window = {};
    global.ResizeObserver = class { constructor(callback) { resize = callback; } observe() {} };
    installFilterOverflow({ querySelector: name => nodes[name] }, () => opened++);
    assert.deepEqual(bar.children, [buttons[0], buttons[1], more]);
    assert.deepEqual(panel.children, [buttons[2]]);
    more.events.click();
    assert.equal(panel.hidden, false);
    assert.equal(opened, 1);
    panel.events.keydown({ key: 'Escape' });
    assert.equal(panel.hidden, true);
    resize([{ contentRect: { width: 100 } }]);
    assert.deepEqual(panel.children, buttons);
    resize([{ contentRect: { width: 300 } }]);
    assert.deepEqual(bar.children, [...buttons, more]);
    assert.equal(panel.children.length, 0);
    assert.equal(more.hidden, true);
  } finally {
    global.document = priorDocument; global.window = priorWindow; global.ResizeObserver = priorObserver;
  }
});

test('combobox keyboard completion, IME, invalid queries and reset preserve UI state', () => {
  class Element {
    constructor() { this.listeners = {}; this.attrs = {}; this.children = []; this.value = ''; this.selectionStart = 0; this.hidden = false; }
    addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }
    fire(name, data = {}) {
      const event = { preventDefault() { this.prevented = true; }, ...data };
      (this.listeners[name] || []).forEach(fn => fn(event));
      return event;
    }
    setAttribute(name, value) { this.attrs[name] = value; }
    getAttribute(name) { return this.attrs[name]; }
    removeAttribute(name) { delete this.attrs[name]; }
    appendChild(child) { this.children.push(child); }
    replaceChildren() { this.children = []; }
    scrollIntoView() {}
    querySelectorAll() { return []; }
    focus() { document.activeElement = this; }
    setSelectionRange(start) { this.selectionStart = start; }
  }
  const selectors = ['form', '#search-query', '#search-suggestions', '#search-error', '.search-count', '.search-empty', '#search-value-menu', '#search-date-toggle', '#search-date-panel', '#search-since', '#search-until', '#search-preview', '#search-preview-count', '.page-search-submit', '.search-query-reset', '#search-preview-title'];
  const elements = Object.fromEntries(selectors.map(selector => [selector, new Element()]));
  const root = new Element();
  root.querySelector = selector => elements[selector];
  const tagButton = new Element();
  tagButton.dataset = { searchField: 'tag' };
  const cards = entries.map(entry => Object.assign(new Element(), { dataset: {
    searchTitle: entry.title, searchDescription: entry.description, searchBody: entry.body, searchTags: entry.tags.join(','), searchStatus: entry.status, searchPublished: entry.published
  } }));
  cards.forEach((card, index) => {
    const tags = entries[index].tags.map(value => {
      const classes = new Set();
      return { textContent: '\n  ' + value + '\n', classes, classList: { toggle(name, on) { if (on) classes.add(name); else classes.delete(name); } } };
    });
    const container = { children: [...tags], appendChild(tag) { this.children = this.children.filter(child => child !== tag); this.children.push(tag); } };
    tags.forEach(tag => { tag.parentNode = container; });
    card.tagContainer = container;
    card.querySelectorAll = selector => {
      assert.equal(selector, '.media-content > .tags > .tag');
      return tags;
    };
  });
  const tagMenu = new Element();
  tagMenu.dataset = { searchMenu: 'tag' };
  const statusMenu = new Element();
  statusMenu.dataset = { searchMenu: 'status' };
  root.querySelectorAll = selector => selector === '[data-search-field]' ? [tagButton]
    : selector === '[data-search-menu]' ? [tagMenu, statusMenu] : cards;
  const document = { querySelector: selector => selector === '.site-search' ? root : null, createElement: () => new Element(), activeElement: null };
  elements['#search-suggestions'].id = 'search-suggestions';
  const callbacks = [];
  vm.runInNewContext(fs.readFileSync(require.resolve('../../js/search.js'), 'utf8'), {
    document, setTimeout: callback => callbacks.push(callback), URLSearchParams,
    window: { location: { search: '?q=body%3Avector' } }
  });
  const input = elements['#search-query'], list = elements['#search-suggestions'];
  const flush = () => { callbacks.splice(0).forEach(callback => callback()); };
  const submit = () => elements.form.fire('submit');
  assert.equal(input.value, 'body:vector');
  assert.equal(elements['.search-query-reset'].hidden, false);
  assert.equal(elements['.search-count'].textContent, '2 / 3');
  input.value = ''; input.selectionStart = 0;
  input.focus(); input.fire('focus');
  assert.equal(input.attrs['aria-expanded'], 'true');
  assert.equal(list.children[0].children[1].textContent, 'Tag');
  assert.ok(input.fire('keydown', { key: 'ArrowDown' }).prevented);
  input.fire('keydown', { key: 'Enter' });
  assert.equal(input.value, 'tag:');
  assert.equal(list.children[0].children[1].textContent, 'work');
  input.fire('keydown', { key: 'ArrowDown' });
  input.fire('keydown', { key: 'Enter' });
  assert.equal(input.value, 'tag:work ');
  assert.deepEqual(cards[2].tagContainer.children.map(tag => tag.textContent.trim()), ['game', 'work']);
  flush();
  assert.equal(elements['#search-preview-count'].textContent, '2件（未確定）');
  assert.equal(elements['#search-preview-title'].hidden, true);
  assert.deepEqual(cards[2].tagContainer.children.map(tag => tag.textContent.trim()), ['game', 'work']);
  submit();
  assert.equal(elements['#search-preview'].hidden, true);
  assert.deepEqual(cards[2].tagContainer.children.map(tag => tag.textContent.trim()), ['work', 'game']);
  assert.ok(cards[2].tagContainer.children[0].classes.has('search-selected-tag'));

  input.fire('compositionstart');
  input.value = 'tag:article'; input.selectionStart = input.value.length;
  input.fire('input');
  assert.ok(!input.fire('keydown', { key: 'Enter', isComposing: true }).prevented);
  input.fire('compositionend');
  flush();
  assert.equal(elements['#search-preview-count'].textContent, '1件（未確定）');
  assert.equal(elements['.search-count'].textContent, '2 / 3');
  submit();
  assert.equal(elements['.search-count'].textContent, '1 / 3');
  input.value = '('; input.fire('input'); flush();
  assert.equal(input.attrs['aria-invalid'], 'true');
  assert.equal(elements['.page-search-submit'].disabled, true);
  assert.equal(elements['#search-preview-title'].hidden, false);
  assert.equal(elements['.search-count'].textContent, '1 / 3');
  assert.equal(cards[1].hidden, false);
  submit(); // Invalid confirmation must not erase the applied results.
  assert.equal(cards[1].hidden, false);

  input.value = '('; input.fire('input');
  input.value = 'tag:work'; input.fire('input'); flush();
  assert.equal(input.attrs['aria-invalid'], undefined);
  assert.equal(elements['.page-search-submit'].disabled, false);
  assert.equal(elements['#search-preview-count'].textContent, '2件（未確定）');
  assert.equal(elements['.search-count'].textContent, '1 / 3');
  submit();
  input.value = ''; input.fire('input'); flush();
  assert.equal(elements['#search-preview-count'].textContent, '3件（未確定）');
  assert.equal(elements['.search-count'].textContent, '2 / 3');
  submit();
  assert.deepEqual(cards[2].tagContainer.children.map(tag => tag.textContent.trim()), ['game', 'work']);

  tagMenu.fire('click');
  const menu = elements['#search-value-menu'];
  assert.equal(menu.children[0].children[1].textContent, 'work');
  assert.equal(menu.children[0].children[2].textContent, '3 → 2');
  menu.children[0].fire('click'); flush();
  assert.equal(input.value, 'tag:work ');
  assert.equal(elements['.search-count'].textContent, '3 / 3');
  assert.equal(elements['#search-preview-count'].textContent, '2件（未確定）');
  submit();
  statusMenu.fire('click');
  menu.children.find(child => child.children[1].textContent === 'released').fire('click'); flush();
  assert.equal(elements['.search-count'].textContent, '2 / 3');
  assert.equal(elements['#search-preview-count'].textContent, '1件（未確定）');
  submit();
  elements['#search-date-panel'].hidden = true;
  elements['#search-date-toggle'].fire('click');
  assert.equal(elements['#search-date-panel'].hidden, false);
  elements['#search-since'].value = '2020-02-29';
  elements['#search-since'].fire('change'); flush();
  assert.ok(input.value.includes('since:2020-02-29'));
  elements['#search-until'].value = '2020-02-29';
  elements['#search-until'].fire('change'); flush();
  assert.ok(input.value.includes('until:2020-02-29'));

  input.value = 'tag:article'; input.fire('input');
  submit(); flush(); // A stale async preview must not reopen after confirmation.
  assert.equal(elements['#search-preview'].hidden, true);
  assert.equal(elements['.search-count'].textContent, '1 / 3');
  elements['.search-query-reset'].fire('click'); flush();
  assert.equal(input.value, '');
  assert.equal(elements['.search-query-reset'].hidden, true);
  assert.equal(document.activeElement, input);
  assert.equal(elements['#search-preview-title'].hidden, true);
  assert.equal(elements['.page-search-submit'].disabled, false);
  assert.equal(elements['.search-count'].textContent, '1 / 3');
});

test('header autocomplete works without the search page and preserves native Enter navigation', async () => {
  const makeElement = () => ({
    listeners: {}, attrs: {}, children: [], value: '', selectionStart: 0,
    addEventListener(name, callback) { (this.listeners[name] ||= []).push(callback); },
    fire(name, data = {}) {
      const event = { preventDefault() { this.prevented = true; }, ...data };
      (this.listeners[name] || []).forEach(callback => callback(event));
      return event;
    },
    setAttribute(name, value) { this.attrs[name] = value; },
    removeAttribute(name) { delete this.attrs[name]; },
    appendChild(child) { this.children.push(child); },
    replaceChildren() { this.children = []; },
    setSelectionRange(caret) { this.selectionStart = caret; },
    focus() { document.activeElement = this; },
    scrollIntoView() {}
  });
  const input = makeElement(), list = makeElement(), header = makeElement();
  list.id = 'header-search-suggestions';
  header.querySelector = selector => selector === 'input' ? input : list;
  const document = { activeElement: input, querySelector: selector => selector === '.navbar-search' ? header : null, createElement: makeElement };
  let requests = 0;
  vm.runInNewContext(fs.readFileSync(require.resolve('../../js/search.js'), 'utf8'), {
    document, setTimeout, console, URLSearchParams,
    window: { location: { search: '?q=tag%3Awork' } },
    fetch: async url => {
      assert.equal(url, '/search-suggestions.json'); requests++;
      return { ok: true, json: async () => entries };
    }
  });
  assert.equal(input.value, 'tag:work');
  input.value = '';
  input.fire('focus');
  assert.equal(list.children[0].children[1].textContent, 'Tag');
  await new Promise(resolve => setImmediate(resolve));
  input.value = 'tag:'; input.selectionStart = 4; input.fire('input');
  assert.equal(list.children[0].children[1].textContent, 'work');
  assert.equal(list.children[0].children[2].textContent, '3 → 2');
  input.fire('keydown', { key: 'ArrowDown' });
  assert.ok(input.fire('keydown', { key: 'Enter' }).prevented);
  assert.equal(input.value, 'tag:work ');
  assert.ok(!input.fire('keydown', { key: 'Enter' }).prevented);
  assert.ok(!header.fire('submit').prevented);
  input.fire('focus');
  assert.equal(requests, 1);
});
