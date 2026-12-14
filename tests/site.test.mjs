import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const css = readFileSync(join(root, 'style.css'), 'utf8');
const js = readFileSync(join(root, 'script.js'), 'utf8');
const meta = (name) => (html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`)) || [])[1];

test('one h1', () => {
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
});

test('title and description lengths fit search results', () => {
  const title = html.match(/<title>([^<]*)<\/title>/)[1];
  assert.ok(title.length >= 30 && title.length <= 60, `title is ${title.length} chars`);
  const desc = meta('description');
  assert.ok(desc.length >= 120 && desc.length <= 160, `description is ${desc.length} chars`);
});

test('canonical matches og:url', () => {
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)[1];
  assert.equal(canonical, meta('og:url'));
});

test('every image has alt text and a size', () => {
  const imgs = html.match(/<img\b[^>]*>/g) || [];
  assert.ok(imgs.length >= 14);
  for (const img of imgs) {
    assert.match(img, /\salt="/, img);
    assert.match(img, /\swidth="\d+"/, img);
    assert.match(img, /\sheight="\d+"/, img);
  }
});

test('local files the page points to exist', () => {
  const refs = [...html.matchAll(/(?:src|href)="([^"#][^"]*)"/g)].map((m) => m[1])
    .filter((u) => !/^(https?:|mailto:|tel:)/.test(u))
    .map((u) => u.split('?')[0]);
  const cssRefs = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
  for (const ref of [...refs, ...cssRefs, 'assets/js/scene.min.js', 'assets/og.jpg']) {
    assert.ok(existsSync(join(root, ref)), `missing ${ref}`);
  }
});

test('no placeholder text', () => {
  for (const [name, text] of [['index.html', html], ['script.js', js]]) {
    assert.doesNotMatch(text, /\b(TODO|FIXME|lorem ipsum)\b|\[X\]/i, name);
  }
});

test('only Compass Digital contact details are used', () => {
  const all = html + js;
  const emails = new Set(all.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []);
  assert.deepEqual([...emails], ['info@compassdigital.space']);
  const phones = new Set((all.match(/(?<![\w/.-])(?:\+94|94|0)\s?7\d(?:\s?\d){7}(?!\d)/g) || []).map((p) => p.replace(/\D/g, '').replace(/^0/, '94')));
  assert.ok(phones.size >= 1);
  for (const p of phones) assert.equal(p, '94763651998');
  assert.match(js, /whatsapp: '94763651998'/);
  assert.match(js, /wa\.me\/\$\{CONFIG\.whatsapp\}/);
});

test('page says it is a concept and shows no prices', () => {
  assert.match(html, /fictional/i);
  assert.match(html, /Nothing is booked or paid/);
  assert.doesNotMatch(html, /(?:Rs\.?|LKR|USD|\$)\s?\d/);
});

test('structured data parses', () => {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.ok(blocks.length >= 1);
  for (const b of blocks) assert.doesNotThrow(() => JSON.parse(b[1]));
});

test('every legend pin has a chapter', () => {
  for (let i = 1; i <= 7; i++) {
    assert.match(html, new RegExp(`href="#pin-${i}"`));
    assert.match(html, new RegExp(`<article class="chapter" id="pin-${i}"`));
  }
});

test('the 3D map starts after every top-level const it uses', () => {
  const lines = js.split('\n');
  const startLine = lines.findIndex((l) => l.startsWith('if (immersive) {'));
  assert.ok(startLine > 0, 'start block missing');
  const lastConst = lines.reduce((acc, l, i) => (/^(const|let) /.test(l) ? i : acc), -1);
  assert.ok(startLine > lastConst, 'start block must come after the last top-level const');
  assert.equal(lines.slice(startLine).join('\n').trim().endsWith('}'), true);
});

test('fonts are not ones used on other Compass pages', () => {
  const families = new Set([...css.matchAll(/font-family: "([^"]+)"/g)].map((m) => m[1]));
  assert.deepEqual([...families].sort(), ['Caprasimo', 'Caveat', 'Spline Sans']);
});
