const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../../js/external_a.js'), 'utf8');
const pageUrl = 'https://wraikny.github.io/articles/example.html';

function anchor(href, attributes = {}) {
    const attrs = new Map(Object.entries({ href, ...attributes }));
    const element = {
        children: [],
        getAttribute: name => attrs.get(name) ?? null,
        setAttribute: (name, value) => attrs.set(name, value),
        appendChild(child) { this.children.push(child); },
        querySelector() { return this.children.find(child => child.className?.includes('fa-external-link-alt')); }
    };
    element.classList = { contains: token => (attrs.get('class') || '').split(/\s+/).includes(token) };
    element.relList = {
        add(...tokens) {
            const rel = new Set((attrs.get('rel') || '').split(/\s+/).filter(Boolean));
            tokens.forEach(token => rel.add(token));
            attrs.set('rel', [...rel].join(' '));
        }
    };
    return element;
}

function run(anchors, readyState = 'complete') {
    let onReady;
    const document = {
        baseURI: pageUrl,
        readyState,
        querySelectorAll(selector) {
            assert.equal(selector, '.article-body a[href], .about-detail .content a[href]');
            return anchors;
        },
        addEventListener(event, callback) {
            assert.equal(event, 'DOMContentLoaded');
            onReady = callback;
        },
        createTextNode: textContent => ({ textContent }),
        createElement: () => ({ setAttribute() {} })
    };
    vm.runInNewContext(source, { document, window: { location: new URL(pageUrl) }, URL });
    return () => onReady();
}

for (const href of [
    'https://wraikny.github.io/about/', '//wraikny.github.io/about/',
    '/about/', 'next.html', '../about/', '#example', '?page=2', '', '   ',
    'mailto:hello@example.com', 'tel:123456', 'ftp://example.com/file',
    'javascript:void(0)', 'data:text/plain,example', 'http://['
]) {
    test(`leaves non-external link unchanged: ${href}`, () => {
        const link = anchor(href, { target: '_self', rel: 'author' });
        run([link]);
        assert.equal(link.getAttribute('target'), '_self');
        assert.equal(link.getAttribute('rel'), 'author');
        assert.equal(link.children.length, 0);
    });
}

for (const href of ['https://example.com/', 'http://example.com/', '//example.com/', 'https://wraikny.github.io:8443/']) {
    test(`annotates external HTTP link: ${href}`, () => {
        const link = anchor(href, { rel: 'nofollow ugc' });
        run([link]);
        assert.equal(link.getAttribute('target'), '_blank');
        assert.deepEqual(new Set(link.getAttribute('rel').split(' ')), new Set(['nofollow', 'ugc', 'noopener', 'noreferrer']));
        assert.equal(link.children.filter(child => child.className === 'fas fa-external-link-alt').length, 1);
    });
}

test('no-icon suppresses decoration while keeping external link protection', () => {
    const link = anchor('https://example.com/', { class: 'button no-icon' });
    run([link]);
    assert.equal(link.getAttribute('target'), '_blank');
    assert.equal(link.children.length, 0);
});

test('does not duplicate an existing icon or decoration when run again', () => {
    const link = anchor('https://example.com/');
    run([link]);
    run([link]);
    assert.equal(link.children.length, 2);
    const existing = anchor('https://example.com/');
    existing.children.push({ className: 'fas fa-external-link-alt' });
    run([existing]);
    assert.equal(existing.children.length, 1);
});

test('a malformed URL does not prevent later links from being processed', () => {
    const link = anchor('https://example.com/');
    run([anchor('http://['), link]);
    assert.equal(link.getAttribute('target'), '_blank');
});

test('waits for DOMContentLoaded when loaded before the document is ready', () => {
    const link = anchor('https://example.com/');
    const ready = run([link], 'loading');
    assert.equal(link.getAttribute('target'), null);
    ready();
    assert.equal(link.getAttribute('target'), '_blank');
});
