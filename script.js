// Kite Lane: a Compass Digital concept page.
// Contact details for the postcard. Replace these before a real launch (see PROJECT-HANDOVER.md).
const CONFIG = {
  whatsapp: '94763651998',
  whatsappShown: '+94 76 365 1998',
  email: 'info@compassdigital.space',
  place: 'Colombo, Sri Lanka',
  brand: 'Kite Lane'
};

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

const root = document.documentElement;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Legend (map key) ---------- */
const legend = $('.legend');
const legendToggle = $('.legend-toggle');
const legendLinks = $$('.legend ol a');
legendToggle.addEventListener('click', () => {
  const open = !legend.classList.contains('open');
  legend.classList.toggle('open', open);
  legendToggle.setAttribute('aria-expanded', String(open));
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && legend.classList.contains('open')) {
    legend.classList.remove('open');
    legendToggle.setAttribute('aria-expanded', 'false');
    legendToggle.focus();
  }
});
$$('.legend a').forEach((a) => a.addEventListener('click', () => {
  legend.classList.remove('open');
  legendToggle.setAttribute('aria-expanded', 'false');
}));

/* ---------- Scroll story ---------- */
const story = $('#story');
const stage = $('#stage');
const hero = $('.hero');
const hint = $('.hint');
const chapters = $$('.chapter');
const win = $('#window');
const canvas = $('#scene');
const bar = $('#progress-bar');
const fmPins = $$('.fm-pins g');
const fmSvg = $('#flatmap');
const PIN_COUNT = chapters.length;
const DAY = [191, 217, 234];
const NIGHT = [10, 43, 51];

const immersive = !reduceMotion && 'IntersectionObserver' in window;
const lengths = { vh: 0, vw: 0, hero: 0, ch: 0, top: 0 };
const view = { chapter: 0, travel: 0, local: 0, night: 0, open: 0, progress: 0 };
const pointer = { x: 0, y: 0, drag: 0, down: false, lastX: 0 };
let scene = null;
let storyVisible = true;
let raf = 0;
let busyUntil = 0;

// One photo layer per pin, cut from the chapter's own photo.
const shots = chapters.map((ch) => {
  const src = $('img', ch);
  const img = document.createElement('img');
  img.alt = '';
  img.width = 1600;
  img.height = 1067;
  img.decoding = 'async';
  img.dataset.srcset = src.getAttribute('srcset');
  win.appendChild(img);
  return img;
});
const ring = document.createElement('div');
ring.className = 'window-ring';
stage.appendChild(ring);

function measure() {
  const vh = window.innerHeight;
  const vw = window.innerWidth;
  // Ignore small height changes from a phone's address bar so the page doesn't jump.
  if (lengths.vw === vw && Math.abs(lengths.vh - vh) < 120 && lengths.vh) return;
  lengths.vh = vh;
  lengths.vw = vw;
  lengths.hero = vh * 0.9;
  lengths.ch = vh * 1.7;
  story.style.setProperty('--story-h', `${lengths.hero + lengths.ch * PIN_COUNT + vh}px`);
  lengths.top = story.getBoundingClientRect().top + window.scrollY;
}

function chapterTop(n) {
  return lengths.top + lengths.hero + (n - 1) * lengths.ch;
}

function readScroll() {
  const y = window.scrollY - lengths.top;
  const total = lengths.hero + lengths.ch * PIN_COUNT;
  view.progress = clamp(y / total);
  if (y < lengths.hero) {
    view.chapter = 0;
    view.local = clamp(y / lengths.hero);
  } else {
    const k = (y - lengths.hero) / lengths.ch;
    view.chapter = Math.min(PIN_COUNT, Math.floor(k) + 1);
    view.local = clamp(k - (view.chapter - 1));
  }
  const c = view.chapter;
  const t = view.local;
  view.travel = c === 0 ? 0 : smooth(clamp(t / 0.38));
  const opening = smooth(clamp((t - 0.36) / 0.3));
  const closing = smooth(clamp((t - 0.82) / 0.16));
  view.open = c === 0 ? 0 : opening * (1 - closing);
  view.night = c === PIN_COUNT ? smooth(clamp(t / 0.42)) : 0;
}

function pinPoint(i) {
  if (scene) return scene.projectPin(i);
  const g = fmPins[i];
  if (!g) return { x: lengths.vw / 2, y: lengths.vh / 2, visible: true };
  const r = $('circle', g).getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  return { x: r.left + r.width / 2 - s.left, y: r.top + r.height / 2 - s.top, visible: true };
}

function placeFlatMap() {
  const c = view.chapter;
  fmPins.forEach((g, i) => g.classList.toggle('on', i === c - 1));
  if (c === 0 && view.local > 0.55) {
    fmSvg.style.setProperty('--fx', '0px');
    fmSvg.style.setProperty('--fy', '0px');
    fmSvg.style.setProperty('--fs', '1');
    return;
  }
  if (c === 0) {
    // Leave room for the headline on the left.
    const wide = lengths.vw > 720;
    fmSvg.style.setProperty('--fx', wide ? `${lengths.vw * 0.16}px` : '0px');
    fmSvg.style.setProperty('--fy', wide ? `${lengths.vh * 0.08}px` : `${lengths.vh * 0.22}px`);
    fmSvg.style.setProperty('--fs', wide ? '0.9' : '1');
    return;
  }
  const circle = $('circle', fmPins[c - 1]);
  const cx = Number(circle.getAttribute('cx'));
  const cy = Number(circle.getAttribute('cy'));
  const w = fmSvg.getBoundingClientRect().width || lengths.vw;
  fmSvg.style.setProperty('--fx', `${((210 - cx) / 420) * w * 1.25}px`);
  fmSvg.style.setProperty('--fy', `${((150 - cy) / 300) * w * 0.42}px`);
  fmSvg.style.setProperty('--fs', '1.55');
}

let lastChapter = -1;
function paint() {
  readScroll();
  const c = view.chapter;

  if (c !== lastChapter) {
    chapters.forEach((ch, i) => ch.classList.toggle('on', i === c - 1));
    legendLinks.forEach((a, i) => {
      if (i === c - 1) a.setAttribute('aria-current', 'step');
      else a.removeAttribute('aria-current');
    });
    shots.forEach((img, i) => {
      img.classList.toggle('on', i === c - 1);
      // Load this photo and the next one only.
      if ((i === c - 1 || i === c) && !img.srcset) {
        img.sizes = '100vw';
        img.srcset = img.dataset.srcset;
      }
    });
    if (!scene) placeFlatMap();
    lastChapter = c;
  }

  const pastHero = c > 0 || view.local > 0.55;
  if (pastHero !== hero.classList.contains('off') && !scene) placeFlatMap();
  hero.classList.toggle('off', pastHero);
  stage.classList.toggle('past-hero', pastHero);
  hint.classList.toggle('off', window.scrollY - lengths.top > 40);
  bar.style.setProperty('--p', view.progress.toFixed(4));

  const night = view.night;
  root.style.setProperty('--night', night.toFixed(3));
  root.classList.toggle('is-night', night > 0.5);
  const col = DAY.map((d, i) => Math.round(lerp(d, NIGHT[i], night)));
  stage.style.backgroundColor = `rgb(${col.join(',')})`;

  if (scene) {
    scene.setState({ chapter: c, travel: view.travel, night, pointer: { x: pointer.x, y: pointer.y }, drag: pointer.drag });
    scene.render();
  }

  // The photo opens from the pin as a growing circle, and the picture settles as you move into it.
  if (c > 0 && view.open > 0.001) {
    const p = pinPoint(c - 1);
    const w = lengths.vw;
    const h = stage.clientHeight;
    const far = Math.hypot(Math.max(p.x, w - p.x), Math.max(p.y, h - p.y));
    const r = 18 + (far - 18) * view.open;
    win.style.clipPath = `circle(${r.toFixed(1)}px at ${p.x.toFixed(1)}px ${p.y.toFixed(1)}px)`;
    const img = shots[c - 1];
    img.style.transformOrigin = `${p.x.toFixed(0)}px ${p.y.toFixed(0)}px`;
    img.style.setProperty('--zoom', (1.3 - 0.3 * view.open).toFixed(4));
    ring.style.width = ring.style.height = `${(r * 2).toFixed(1)}px`;
    ring.style.left = `${(p.x - r).toFixed(1)}px`;
    ring.style.top = `${(p.y - r).toFixed(1)}px`;
    ring.style.opacity = view.open < 0.92 ? '1' : String(clamp((1 - view.open) * 12));
  } else {
    win.style.clipPath = 'circle(0px at 50% 50%)';
    ring.style.opacity = '0';
  }
}

function loop() {
  raf = 0;
  if (!storyVisible) return;
  paint();
  // The 3D map keeps moving (bus, kite, smoke) while it's on screen; the flat map only while it glides.
  if (scene || performance.now() < busyUntil) raf = requestAnimationFrame(loop);
}
function kick() {
  busyUntil = performance.now() + 1000;
  if (!raf) raf = requestAnimationFrame(loop);
}

function goToPin(n) {
  const top = chapterTop(n) + lengths.ch * 0.55;
  window.scrollTo({ top, behavior: 'smooth' });
  const ch = chapters[n - 1];
  ch.setAttribute('tabindex', '-1');
  setTimeout(() => ch.focus({ preventScroll: true }), 650);
}

function setUpStory() {
  root.classList.add('immersive');
  measure();
  $$('a[data-pin]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    goToPin(Number(a.dataset.pin));
  }));
  window.addEventListener('scroll', kick, { passive: true });
  window.addEventListener('resize', () => {
    measure();
    lengths.top = story.getBoundingClientRect().top + window.scrollY;
    if (scene) scene.resize();
    lastChapter = -1;
    kick();
  });
  stage.addEventListener('pointermove', (e) => {
    const s = stage.getBoundingClientRect();
    pointer.x = ((e.clientX - s.left) / s.width) * 2 - 1;
    pointer.y = ((e.clientY - s.top) / s.height) * 2 - 1;
    if (pointer.down) {
      pointer.drag = clamp(pointer.drag + (e.clientX - pointer.lastX) * 0.004, -0.9, 0.9);
      pointer.lastX = e.clientX;
    }
    kick();
  });
  canvas.addEventListener('pointerdown', (e) => {
    pointer.down = true;
    pointer.lastX = e.clientX;
    canvas.classList.add('dragging');
  });
  const release = () => { pointer.down = false; canvas.classList.remove('dragging'); };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  canvas.addEventListener('dblclick', () => { pointer.drag = 0; kick(); });
  new IntersectionObserver((entries) => {
    storyVisible = entries[0].isIntersecting;
    if (storyVisible) kick();
  }).observe(story);
  // Fold the legend once the story's stage has scrolled away.
  new IntersectionObserver((entries) => {
    const away = !entries[0].isIntersecting;
    root.classList.toggle('compact-legend', away);
    if (!away) {
      legend.classList.remove('open');
      legendToggle.setAttribute('aria-expanded', 'false');
    }
  }, { rootMargin: '0px 0px -60% 0px' }).observe(story);
  paint();
}

/* ---------- Look around: the photo reel ---------- */
const reel = $('#reel');
const reelButtons = $$('#reel button');
const viewerImg = $('#viewer-img');
const viewerCap = $('#viewer-cap');
let reelIndex = 0;
let reelTurn = 0;
$('#reel-total').textContent = String(reelButtons.length);

function showReel(i, focus = false) {
  const n = reelButtons.length;
  const next = (i + n) % n;
  let delta = next - reelIndex;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  reelTurn -= delta * (360 / n);
  reelIndex = next;
  reel.style.setProperty('--turn', `${reelTurn}deg`);
  reelButtons.forEach((b, k) => b.setAttribute('aria-current', String(k === next)));
  const b = reelButtons[next];
  viewerImg.classList.add('swap');
  setTimeout(() => {
    viewerImg.onload = () => viewerImg.classList.remove('swap');
    viewerImg.src = `${b.dataset.src}?auto=format&fit=crop&w=1200&q=70`;
    viewerImg.alt = b.dataset.alt;
    viewerCap.textContent = b.dataset.cap;
    if (viewerImg.complete) viewerImg.classList.remove('swap');
  }, reduceMotion ? 0 : 180);
  $('#reel-n').textContent = String(next + 1);
  if (focus) b.focus();
}
reelButtons.forEach((b, i) => {
  b.addEventListener('click', () => showReel(i));
  b.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); showReel(reelIndex + 1, true); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); showReel(reelIndex - 1, true); }
  });
});
$('#reel-prev').addEventListener('click', () => showReel(reelIndex - 1));
$('#reel-next').addEventListener('click', () => showReel(reelIndex + 1));
reelButtons[0].setAttribute('aria-current', 'true');

/* ---------- The postcard ---------- */
root.classList.add('js-card');
const form = $('#card-form');
const sent = $('#sent');
const status = $('#status');
const counts = { nights: 2, adults: 2, children: 0 };
const LIMITS = { nights: [1, 14], adults: [1, 6], children: [0, 4] };
const dateInput = $('#f-date');

function todayISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}
dateInput.min = todayISO();

function renderSteppers() {
  $$('.stepper').forEach((st) => {
    const f = st.dataset.field;
    $('output', st).textContent = String(counts[f]);
    const [lo, hi] = LIMITS[f];
    $('[data-step="-1"]', st).disabled = counts[f] <= lo;
    $('[data-step="1"]', st).disabled = counts[f] >= hi;
  });
}
$$('.stepper button').forEach((b) => b.addEventListener('click', () => {
  const f = b.closest('.stepper').dataset.field;
  const [lo, hi] = LIMITS[f];
  counts[f] = clamp(counts[f] + Number(b.dataset.step), lo, hi);
  renderSteppers();
}));
renderSteppers();

$('#turn-over').addEventListener('click', () => {
  form.classList.add('flipped');
  setTimeout(() => $('#f-note').focus({ preventScroll: true }), reduceMotion ? 0 : 500);
});
$('#turn-back').addEventListener('click', () => {
  form.classList.remove('flipped');
  setTimeout(() => $('#turn-over').focus({ preventScroll: true }), reduceMotion ? 0 : 500);
});

function showError(id, on) {
  $(`#e-${id}`).hidden = !on;
  $(`#f-${id}`).setAttribute('aria-invalid', String(on));
  if (on) $(`#f-${id}`).setAttribute('aria-describedby', `e-${id}`);
  else $(`#f-${id}`).removeAttribute('aria-describedby');
}

function niceDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function buildMessage(v) {
  const guests = `${v.adults} adult${v.adults === 1 ? '' : 's'}${v.children ? `, ${v.children} child${v.children === 1 ? '' : 'ren'}` : ''}`;
  return [
    `Hello Compass Digital, I'd like to ask about a stay at ${CONFIG.brand} (concept page).`,
    '',
    `Name: ${v.name}`,
    `Arriving: ${niceDate(v.date)}`,
    `Nights: ${v.nights}`,
    `Guests: ${guests}`,
    `Phone: ${v.phone}`,
    v.note ? `Note: ${v.note}` : '',
    '',
    'This is a request only. Nothing is booked or paid yet.'
  ].filter((line, i, all) => line !== '' || all[i - 1] !== '').join('\n');
}

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const v = {
    name: $('#f-name').value.trim(),
    date: dateInput.value,
    phone: $('#f-phone').value.trim(),
    note: $('#f-note').value.trim(),
    ...counts
  };
  const badName = v.name.length < 2;
  const badDate = !v.date || v.date < dateInput.min;
  const badPhone = (v.phone.match(/\d/g) || []).length < 7;
  showError('name', badName);
  showError('date', badDate);
  showError('phone', badPhone);
  if (badName || badDate || badPhone) {
    status.textContent = 'A few lines on the postcard still need filling in.';
    const first = badName ? '#f-name' : badDate ? '#f-date' : '#f-phone';
    $(first).focus();
    return;
  }
  status.textContent = '';
  const text = buildMessage(v);
  $('#pm-date').textContent = `Posted · ${niceDate(todayISO())} · Colombo`;
  // Drop the stamp onto the stamp box, wherever the layout has put it.
  const box = $('.stamp-box').getBoundingClientRect();
  const card = form.getBoundingClientRect();
  const stamp = form.querySelector('.stamp');
  const mark = form.querySelector('.postmark');
  stamp.style.left = `${box.left - card.left}px`;
  stamp.style.top = `${box.top - card.top}px`;
  stamp.style.width = `${box.width}px`;
  stamp.style.height = `${box.height}px`;
  stamp.style.right = 'auto';
  mark.style.left = `${box.left - card.left - mark.offsetWidth * 0.55}px`;
  mark.style.top = `${box.top - card.top + box.height * 0.1}px`;
  mark.style.right = 'auto';
  form.classList.add('posted');
  $('#summary').textContent = text;
  $('#send-wa').href = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
  $('#send-mail').href = `mailto:${CONFIG.email}?subject=${encodeURIComponent(`Stay request: ${CONFIG.brand}`)}&body=${encodeURIComponent(text)}`;
  setTimeout(() => {
    sent.hidden = false;
    sent.focus();
    status.textContent = 'Your postcard is stamped. Choose WhatsApp or email to send it.';
  }, reduceMotion ? 0 : 1100);
});

$('#edit-card').addEventListener('click', () => {
  sent.hidden = true;
  form.classList.remove('posted');
  form.classList.add('flipped');
  status.textContent = '';
  $('#f-name').focus();
});

/* ---------- Start: the story, then the 3D village map (keep this block last) ---------- */
function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

async function startScene() {
  root.classList.add('gl');
  try {
    const mod = await import('./assets/js/scene.min.js');
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    scene = mod.createScene(canvas);
    canvas.addEventListener('webglcontextlost', () => {
      scene = null;
      root.classList.remove('gl');
      lastChapter = -1;
      kick();
    });
    lastChapter = -1;
    kick();
  } catch (err) {
    scene = null;
    root.classList.remove('gl');
    lastChapter = -1;
    kick();
  }
}

if (!immersive) root.classList.add('compact-legend');
if (immersive) {
  setUpStory();
  if (webglAvailable()) startScene();
}
