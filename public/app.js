/* =====================================================================
   Slayders AI — app.js  (Premium redesign, T2 — emoji-free)
   Telegram Mini App · Vanilla JS · No bundler
   API contract: /api/me, /api/history, /api/chat, /api/plan/:id/start,
                 /api/jobs/:id, /api/jobs/:id/file, /api/upload
   ===================================================================== */

'use strict';

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   ICON REGISTRY — Lucide-style inline SVG
   24×24 viewBox, stroke=currentColor, sw=1.75, round caps/joins, no fill
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

const ICONS = {
  /* service cards */
  presentation: `<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4" stroke-linecap="round"/>`,
  'file-text':  `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><line x1="10" y1="9" x2="8" y2="9"/>`,
  'book-open':  `<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>`,
  'list-checks':`<path d="M10 6h11M10 12h11M10 18h11"/><polyline points="3 6 4 7 6 5"/><polyline points="3 12 4 13 6 11"/><polyline points="3 18 4 19 6 17"/>`,
  'grid-3x3':   `<rect x="3" y="3" width="4" height="4" rx="0.5"/><rect x="10" y="3" width="4" height="4" rx="0.5"/><rect x="17" y="3" width="4" height="4" rx="0.5"/><rect x="3" y="10" width="4" height="4" rx="0.5"/><rect x="10" y="10" width="4" height="4" rx="0.5"/><rect x="17" y="10" width="4" height="4" rx="0.5"/><rect x="3" y="17" width="4" height="4" rx="0.5"/><rect x="10" y="17" width="4" height="4" rx="0.5"/><rect x="17" y="17" width="4" height="4" rx="0.5"/>`,
  'pen-line':   `<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>`,
  target:       `<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>`,
  'columns-2':  `<rect x="3" y="3" width="7" height="18" rx="1"/><rect x="14" y="3" width="7" height="18" rx="1"/>`,
  paperclip:    `<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>`,
  /* navigation */
  home:         `<path d="M3 9.5L12 3l9 6.5V21H15v-6H9v6H3V9.5z"/>`,
  'message-circle': `<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>`,
  folder:       `<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>`,
  user:         `<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>`,
  /* actions */
  send:         `<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>`,
  download:     `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>`,
  check:        `<polyline points="20 6 9 17 4 12"/>`,
  x:            `<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>`,
  eye:          `<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>`,
  sparkles:     `<path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5z"/><path d="M5 3l.75 2.25L8 6l-2.25.75L5 9l-.75-2.25L2 6l2.25-.75z"/><path d="M19 15l.75 2.25L22 18l-2.25.75L19 21l-.75-2.25L16 18l2.25-.75z"/>`,
  'arrow-right':`<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>`,
  'file-blank': `<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/>`,
  empty: `<circle cx="12" cy="12" r="10"/><line x1="8" y1="12" x2="16" y2="12"/>`,
  'graduation-cap': `<path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>`,
};

/**
 * Returns a full <svg> string for the given icon name.
 * @param {string} name  - key in ICONS
 * @param {number} size  - px (default 20)
 * @param {string} extra - extra attributes on <svg>
 */
function icon(name, size = 20, extra = '') {
  const paths = ICONS[name] ?? ICONS['file-blank'];
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${paths}</svg>`;
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   CONSTANTS & LOOKUP TABLES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

const KIND_LABELS = {
  prezentatsiya: 'Prezentatsiya',
  referat:       'Referat',
  mustaqil_ish:  'Mustaqil ish',
  test:          'Test',
  krossvord:     'Krossvord',
  esse:          'Esse',
  swot:          'SWOT tahlil',
  t_chizma:      'T-chizma',
  tahrirlash:    'Faylni tahrirlash',
  boshqa:        'Boshqa',
};

// Icon key for each kind (maps to ICONS registry)
const KIND_ICON = {
  prezentatsiya: 'presentation',
  referat:       'file-text',
  mustaqil_ish:  'book-open',
  test:          'list-checks',
  krossvord:     'grid-3x3',
  esse:          'pen-line',
  swot:          'target',
  t_chizma:      'columns-2',
  tahrirlash:    'pen-line',
  boshqa:        'file-blank',
};

const PLAN_FIELD_LABELS = {
  kind:        'Tur',
  title:       'Sarlavha',
  topic:       'Mavzu',
  subject:     'Fan',
  institution: 'Universitet',
  faculty:     'Fakultet',
  author:      'Bajaruvchi',
  teacher:     'Qabul qiluvchi',
  group:       'Guruh',
  size:        'Hajm',
  language:    'Til',
  style:       'Uslub',
  details:     'Reja',
};

const JOB_STATUS_LABELS = {
  queued:    'Navbatda',
  running:   'Tayyorlanmoqda',
  done:      'Tayyor',
  failed:    'Xatolik',
  cancelled: "To'xtatildi",
};

// 4 checklist steps for the job card
const JOB_STEPS = [
  'Reja qabul qilindi',
  'Matn yozilmoqda',
  'Dizayn',
  'Fayl tayyor',
];

// Service definitions — icon key + one-line Uzbek description
const SERVICES = [
  {
    key:  'prezentatsiya',
    ex:   6, // sample pages: public/ex-prezentatsiya-N.jpg
    label: 'Prezentatsiya',
    desc:  'Slaydlar bilan taqdimot',
    iconKey: 'presentation',
  },
  {
    key:  'referat',
    ex:   4, // sample pages: public/ex-referat-N.jpg
    label: 'Referat',
    desc:  'Ilmiy matn va manbalar',
    iconKey: 'file-text',
  },
  {
    key:  'mustaqil_ish',
    ex:   4, // sample pages: public/ex-mustaqil_ish-N.jpg
    label: 'Mustaqil ish',
    desc:  "O'quv topshiriqlar",
    iconKey: 'book-open',
  },
  {
    key:  'test',
    ex:   3, // sample pages: public/ex-test-N.jpg
    label: 'Test',
    desc:  "Savollar to'plami",
    iconKey: 'list-checks',
  },
  {
    key:  'krossvord',
    ex:   2, // sample pages: public/ex-krossvord-N.jpg
    label: 'Krossvord',
    desc:  "Soʼzlar panjara oʼyini",
    iconKey: 'grid-3x3',
  },
  {
    key:  'esse',
    ex:   1, // sample pages: public/ex-esse-N.jpg
    label: 'Esse',
    desc:  'Fikrlar va mulohazalar',
    iconKey: 'pen-line',
  },
  {
    key:  'swot',
    ex:   3, // sample pages: public/ex-swot-N.jpg
    label: 'SWOT tahlil',
    desc:  'Kuchli/zaif tomonlar',
    iconKey: 'target',
  },
  {
    key:  't_chizma',
    ex:   2, // sample pages: public/ex-t_chizma-N.jpg
    label: 'T-chizma',
    desc:  "Taqqoslash jadvali",
    iconKey: 'columns-2',
  },
  {
    key:  'tahrirlash',
    ex:   0,
    label: 'Faylni tahrirlash',
    desc:  "Word/PDF/Slayd tahrir va kengaytirish",
    iconKey: 'pen-line',
  },
];

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   THEME & AUTH HELPERS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function applyTheme() {
  const tg = window.Telegram?.WebApp;
  if (!tg) return;
  const p = tg.themeParams || {};
  const root = document.documentElement.style;
  const map = {
    '--tg-bg':           p.bg_color,
    '--tg-secondary-bg': p.secondary_bg_color,
    '--tg-text':         p.text_color,
    '--tg-hint':         p.hint_color,
    '--tg-link':         p.link_color,
    '--tg-button':       p.button_color,
    '--tg-button-text':  p.button_text_color,
    '--tg-header-bg':    p.header_bg_color,
  };
  for (const [k, v] of Object.entries(map)) {
    if (v) root.setProperty(k, v);
  }
  if (p.bg_color) document.body.style.background = p.bg_color;
}

function getDevUserId() {
  return new URLSearchParams(location.search).get('dev') || null;
}
function getInitData() {
  const tg = window.Telegram?.WebApp;
  if (tg?.initData) return tg.initData;
  return null;
}
function authHeaders(extra = {}) {
  const devId = getDevUserId();
  const initData = getInitData();
  const h = { 'Content-Type': 'application/json', ...extra };
  if (devId) {
    h['X-Dev-User'] = devId;
  } else if (initData) {
    h['X-Init-Data'] = initData;
  }
  return h;
}

// The app is served from a fixed GitHub Pages address; the server sits behind a tunnel whose
// address changes on every restart, so the current one comes from ?api= or the repo's api.json.
const ON_PAGES = location.hostname.endsWith('github.io');
const API_JSON = 'https://api.github.com/repos/aeolian1014/slayders/contents/api.json';
const DEFAULT_API = 'https://slayders-server.onrender.com';
function cleanApi(u) {
  try {
    const x = new URL(u);
    if (x.protocol !== 'https:') return '';
    if (x.hostname.endsWith('.trycloudflare.com') || x.hostname.endsWith('.onrender.com') || x.hostname === 'slayders-server.onrender.com') {
      return x.origin;
    }
    return '';
  } catch { return ''; }
}
let API = cleanApi(new URLSearchParams(location.search).get('api')) || DEFAULT_API;
async function refreshApi() {
  if (!ON_PAGES) return false;
  try {
    const r = await fetch(API_JSON + '?t=' + Date.now(), { cache: 'no-store', headers: { Accept: 'application/vnd.github.raw+json' } });
    const u = cleanApi((await r.json()).api);
    if (u && u !== API) { API = u; return true; }
  } catch { /* offline */ }
  return false;
}

async function apiFetch(path, opts = {}, retried = false) {
  if (ON_PAGES && !API) await refreshApi();
  let res;
  try {
    res = await fetch(API + path, { ...opts, headers: authHeaders(opts.headers || {}) });
  } catch (err) {
    if (!retried && await refreshApi()) return apiFetch(path, opts, true);
    throw err;
  }
  // 530/502 = Cloudflare can't reach an old tunnel address
  if ((res.status === 530 || res.status === 502) && !retried && await refreshApi()) return apiFetch(path, opts, true);
  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    return { ok: res.ok, status: res.status, data: null, raw: res };
  }
  const data = await res.json();
  return { ok: res.ok, status: res.status, data, raw: res };
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   UTILS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function fmtTime(ts) {
  return new Date(ts).toLocaleTimeString('uz', { hour: '2-digit', minute: '2-digit' });
}
function fmtDate(ts) {
  return new Date(ts).toLocaleDateString('uz', { day: 'numeric', month: 'short' });
}
function haptic(type = 'light') {
  window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(type);
}
function hapticNotif(type = 'success') {
  window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(type);
}
function autoGrow(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}
function scrollToBottom(smooth = false) { // smooth scrolling fought with the layout changes of each new bubble and read as shaking
  const el = $msgs;
  el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'instant' });
}
function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   STATE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

const state = {
  me: null,
  messages: [],
  plan: null,
  jobs: [],
  runningJobs: {},
  sending: false,
  activeTab: 'home',
  // Attachment state for current message
  pendingAttachments: [], // [{file, id, name, size}] — id set after upload
};

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   DOM REFS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

const $banner    = document.getElementById('banner');
const $tabBtns   = document.querySelectorAll('.tab-btn');
const $screens   = document.querySelectorAll('.screen');
const $msgs      = document.getElementById('messages');
const $typing    = document.getElementById('typing');
const $chipsBar  = document.getElementById('chips-bar');
const $input     = document.getElementById('input');
const $sendBtn   = document.getElementById('send-btn');
const $quotaInfo = document.getElementById('quota-info');
const $quotaWarn = document.getElementById('quota-warn');
const $homeLimitText  = document.getElementById('home-limit-text');
const $homeSkeleton   = document.getElementById('home-skeleton');
const $serviceGrid    = document.getElementById('service-grid');
const $filesList      = document.getElementById('files-list');
const $filesSkeleton  = document.getElementById('files-skeleton');
const $attachBtn      = document.getElementById('attach-btn');
const $fileInput      = document.getElementById('file-input');
const $attachChips    = document.getElementById('attach-chips');
const $attachNotice   = document.getElementById('attach-notice');
const $attachNoticeClose = document.getElementById('attach-notice-close');
const $attachPointer  = document.getElementById('attach-pointer');

function showAttachHint() {
  if ($attachNotice) $attachNotice.classList.remove('hidden');
  if ($attachBtn) $attachBtn.classList.add('highlight');
  if ($attachPointer) $attachPointer.classList.remove('hidden');
}

function hideAttachHint() {
  if ($attachNotice) $attachNotice.classList.add('hidden');
  if ($attachBtn) $attachBtn.classList.remove('highlight');
  if ($attachPointer) $attachPointer.classList.add('hidden');
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   VIEWPORT STABLE HEIGHT (keyboard-safe layout)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function applyStableHeight() {
  const tg = window.Telegram?.WebApp;
  // Use Telegram's stable viewport height when available, otherwise fall back to dvh
  const h = tg?.viewportStableHeight
    ? `${tg.viewportStableHeight}px`
    : '100dvh';
  document.documentElement.style.setProperty('--tg-viewport-stable-height', h);
}

if (window.Telegram?.WebApp) {
  window.Telegram.WebApp.onEvent('viewportChanged', applyStableHeight);
}
applyStableHeight();

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   BANNER
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

let _bannerTimer = null;
function showBanner(text, kind = 'error', autoHideMs = 0) {
  $banner.className = `banner ${kind}`;
  $banner.textContent = text;
  clearTimeout(_bannerTimer);
  if (autoHideMs) _bannerTimer = setTimeout(hideBanner, autoHideMs);
}
function hideBanner() {
  $banner.className = 'banner hidden';
  $banner.textContent = '';
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   QUOTA / LIMIT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function updateQuota(freeLeft, freeLimit, balance, price) {
  if (freeLeft == null) return;
  const limit = freeLimit ?? 100;
  $quotaInfo.textContent =
    `Bugun bepul: ${freeLeft}/${limit} · Balans: ${balance ?? 0} so'm`;

  // Home limit chip
  if ($homeLimitText) {
    $homeLimitText.textContent = `Bugun ${freeLeft} ta bepul xabar qoldi`;
  }

  if (freeLeft === 0) {
    $quotaWarn.textContent =
      `Bepul xabarlar tugadi. Endi har bir xabar ${price ?? 100} so'm. ` +
      `Faqat buyurtmangiz haqida yozing.`;
    $quotaWarn.classList.remove('hidden');
  } else {
    $quotaWarn.classList.add('hidden');
  }

  // Profile ring update (if me is set)
  updateProfileRing(freeLeft, freeLimit, balance, price);
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   PROFILE RING
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function updateProfileRing(freeLeft, freeLimit, balance, price) {
  const ringFill  = document.getElementById('ring-fill');
  const ringLabel = document.getElementById('ring-label');
  const statBal   = document.getElementById('stat-balance');
  const statPrice = document.getElementById('stat-price');

  const limit = freeLimit ?? 100;
  const left  = freeLeft  ?? 0;
  const circumference = 2 * Math.PI * 50; // r=50 → ~314

  if (ringFill) {
    const pct = limit > 0 ? left / limit : 0;
    const offset = circumference * (1 - pct);
    ringFill.style.strokeDasharray = circumference;
    ringFill.style.strokeDashoffset = offset;
  }
  if (ringLabel) ringLabel.textContent = left;
  if (statBal)   statBal.textContent   = balance ?? 0;
  if (statPrice) statPrice.textContent = price ?? 100;

  // Referral stats in profile
  const ref = state.me?.referral;
  const refCreditsBadge = document.getElementById('ref-credits-count');
  const refInvitedCount = document.getElementById('ref-invited-count');
  const refNextInfo     = document.getElementById('ref-next-info');
  const refProgressFill = document.getElementById('ref-progress-fill');

  if (ref) {
    if (refCreditsBadge) refCreditsBadge.textContent = ref.credits ?? 0;
    if (refInvitedCount) refInvitedCount.textContent = ref.count ?? 0;
    if (refNextInfo) refNextInfo.textContent = `Yana ${ref.nextIn ?? 5} ta qoldi`;
    if (refProgressFill) {
      const step = (ref.count || 0) % 5;
      const pct = (step / 5) * 100;
      refProgressFill.style.width = `${pct}%`;
    }
  }

  // Inject SVG gradient def if missing
  injectRingGradient();
}

let _gradientInjected = false;
function injectRingGradient() {
  if (_gradientInjected) return;
  _gradientInjected = true;
  const svg = document.querySelector('.ring-svg');
  if (!svg) return;
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  defs.innerHTML = `
    <linearGradient id="ring-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%"   stop-color="#6C5CE7"/>
      <stop offset="100%" stop-color="#00B8D9"/>
    </linearGradient>`;
  svg.prepend(defs);
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   TYPING INDICATOR
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function showTyping() { $typing.classList.remove('hidden'); scrollToBottom(false); }
function hideTyping() { $typing.classList.add('hidden'); }

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   SUGGESTION CHIPS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function showChips() {
  if (state.messages.length > 0) $chipsBar.classList.remove('hidden');
}
function hideChips() {
  $chipsBar.classList.add('hidden');
}

// Starter suggestions shown in an empty (newly opened) chat
const STARTERS = [
  'Prezentatsiya tayyorlab ber: ',
  'Referat yozib ber: ',
  'Esse yozib ber: ',
  'Test savollari tuzib ber: ',
  'SWOT tahlil qilib ber: ',
];

function bindChip(btn) {
  btn.addEventListener('click', () => {
    haptic('medium');
    $input.value = btn.dataset.text;
    autoGrow($input);
    $input.focus();
    hideChips();
  });
}
document.querySelectorAll('.chip').forEach(bindChip);

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   TAB NAVIGATION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

const tgWebApp = window.Telegram?.WebApp;

function switchTab(tab, { silent = false } = {}) {
  if (state.activeTab === tab && !silent) return;
  state.activeTab = tab;
  if (tab !== 'chat') showTemplatePicker(false);

  // Update tabs
  $tabBtns.forEach(btn => {
    const isActive = btn.dataset.tab === tab;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });

  // Update screens
  $screens.forEach(s => {
    const isActive = s.id === `screen-${tab}`;
    s.classList.toggle('active', isActive);
  });

  // Telegram BackButton: show on non-home tabs
  if (tgWebApp?.BackButton) {
    if (tab === 'home') {
      tgWebApp.BackButton.hide();
    } else {
      tgWebApp.BackButton.show();
    }
  }

  // Tab-specific refresh
  if (tab === 'files') renderFilesList();
  if (tab === 'chat')  { scrollToBottom(false); showChips(); showAttachHint(); }
  else { hideAttachHint(); }
  if (tab === 'profile') updateProfileRing(
    state.me?.freeLeft, state.me?.freeLimit,
    state.me?.balance,  state.me?.price
  );

  // Motion: animate active screen
  if (!prefersReducedMotion() && window.Motion?.animate) {
    const screen = document.getElementById(`screen-${tab}`);
    if (screen) {
      Motion.animate(screen, { opacity: [0, 1], y: [8, 0] }, { duration: 0.18, easing: 'ease-out' });
    }
  }
}

$tabBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    haptic('light');
    switchTab(btn.dataset.tab);
  });
});

// Telegram back button → home
if (tgWebApp?.BackButton) {
  tgWebApp.BackButton.onClick(() => switchTab('home'));
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   HOME: SERVICE GRID
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

// Full-screen sample pages of a real finished file for one service.
function showExamples(svc) {
  const box = document.createElement('div');
  box.className = 'ex-view';
  const pages = Array.from({ length: svc.ex || 0 }, (_, i) => `<img src="ex-${svc.key}-${i + 1}.jpg" alt="${esc(svc.label)} namunasi, ${i + 1}-sahifa" loading="lazy">`).join('');
  box.innerHTML = `
    <div class="ex-head">
      <span class="ex-title">${esc(svc.label)} — namuna</span>
      <button class="ex-close" aria-label="Yopish">${icon('x', 20)}</button>
    </div>
    <div class="ex-pages">${pages}</div>
    <button class="btn btn-primary ex-order">${esc(svc.label)} buyurtma qilish</button>`;
  const close = () => box.remove();
  box.querySelector('.ex-close').addEventListener('click', close);
  box.querySelector('.ex-order').addEventListener('click', () => {
    close();
    [...$serviceGrid.querySelectorAll('.service-card')].find(c => c.getAttribute('aria-label') === svc.label)?.click();
  });
  document.body.appendChild(box);
}

// ── Presentation Template Picker (Optional Carousel & Preview Modal) ──
const SLIDE_TEMPLATES = [
  {
    "id": "auto",
    "name": "✨ AI Avto",
    "category": "all",
    "badge": "Tavsiya",
    "isAi": true,
    "desc": "Mavzuingiz mazmuniga qarab sun'iy intellekt eng mos ranglar, shriftlar va vizual bloklarni avtomatik tanlaydi. Har qanday mavzuga 100% mos keladi.",
    "tags": [
      "Barcha fanlar",
      "Avtomatik moslashuv",
      "Optimal tanlov"
    ]
  },
  {
    "id": "business_business_growth_strategy_powerpoint_templates",
    "name": "Business Growth Strategy",
    "category": "Business",
    "badge": "Biznes",
    "img": "templates-preview/business_business_growth_strategy_powerpoint_templates.jpeg",
    "pptx": "templates/Business/Business Growth Strategy PowerPoint Templates.pptx",
    "desc": "Biznes sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Business",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "business_strategic_corporate_leadership_powerpoint_templates",
    "name": "Strategic corporate Leadership",
    "category": "Business",
    "badge": "Biznes",
    "img": "templates-preview/business_strategic_corporate_leadership_powerpoint_templates.jpeg",
    "pptx": "templates/Business/Strategic corporate Leadership PowerPoint Templates.pptx",
    "desc": "Biznes sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Business",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "business_unlocking_business_potential_powerpoint_templates",
    "name": "Unlocking Business Potential",
    "category": "Business",
    "badge": "Biznes",
    "img": "templates-preview/business_unlocking_business_potential_powerpoint_templates.jpeg",
    "pptx": "templates/Business/Unlocking Business Potential PowerPoint Templates.pptx",
    "desc": "Biznes sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Business",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "business_user_centric_innovation_powerpoint_templates",
    "name": "User-Centric Innovation",
    "category": "Business",
    "badge": "Biznes",
    "img": "templates-preview/business_user_centric_innovation_powerpoint_templates.jpeg",
    "pptx": "templates/Business/User-Centric Innovation PowerPoint Templates.pptx",
    "desc": "Biznes sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Business",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "education_back_to_school_journey_powerpoint_templates",
    "name": "Back to School Journey",
    "category": "Education",
    "badge": "Ta'lim",
    "img": "templates-preview/education_back_to_school_journey_powerpoint_templates.jpeg",
    "pptx": "templates/Education/Back to School Journey PowerPoint Templates.pptx",
    "desc": "Ta'lim sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Education",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "education_creative_learning_growth_powerpoint_templates",
    "name": "Creative Learning Growth",
    "category": "Education",
    "badge": "Ta'lim",
    "img": "templates-preview/education_creative_learning_growth_powerpoint_templates.jpeg",
    "pptx": "templates/Education/Creative Learning Growth PowerPoint Templates.pptx",
    "desc": "Ta'lim sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Education",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "education_creative_steam_education_powerpoint_templates",
    "name": "Creative STEAM Education",
    "category": "Education",
    "badge": "Ta'lim",
    "img": "templates-preview/education_creative_steam_education_powerpoint_templates.jpeg",
    "pptx": "templates/Education/Creative STEAM Education PowerPoint Templates.pptx",
    "desc": "Ta'lim sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Education",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "education_digital_innovation_learning_powerpoint_templates",
    "name": "Digital Innovation Learning",
    "category": "Education",
    "badge": "Ta'lim",
    "img": "templates-preview/education_digital_innovation_learning_powerpoint_templates.jpeg",
    "pptx": "templates/Education/Digital Innovation Learning PowerPoint Templates.pptx",
    "desc": "Ta'lim sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Education",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "education_inspiring_knowledge_learning_powerpoint_templates",
    "name": "Inspiring Knowledge Learning",
    "category": "Education",
    "badge": "Ta'lim",
    "img": "templates-preview/education_inspiring_knowledge_learning_powerpoint_templates.jpeg",
    "pptx": "templates/Education/Inspiring Knowledge Learning PowerPoint Templates.pptx",
    "desc": "Ta'lim sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Education",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "finance_economical_stock_trading_powerpoint_templates",
    "name": "Economical Stock Trading",
    "category": "Finance",
    "badge": "Moliya",
    "img": "templates-preview/finance_economical_stock_trading_powerpoint_templates.jpeg",
    "pptx": "templates/Finance/Economical Stock Trading PowerPoint Templates.pptx",
    "desc": "Moliya sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Finance",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "finance_financial_growth_rocket_powerpoint_templates",
    "name": "Financial Growth Rocket",
    "category": "Finance",
    "badge": "Moliya",
    "img": "templates-preview/finance_financial_growth_rocket_powerpoint_templates.jpeg",
    "pptx": "templates/Finance/Financial Growth Rocket PowerPoint Templates.pptx",
    "desc": "Moliya sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Finance",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "finance_financial_security_powerpoint_templates",
    "name": "Financial Security",
    "category": "Finance",
    "badge": "Moliya",
    "img": "templates-preview/finance_financial_security_powerpoint_templates.jpeg",
    "pptx": "templates/Finance/Financial Security PowerPoint Templates.pptx",
    "desc": "Moliya sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Finance",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "finance_next_gen_ai_finance_powerpoint_templates",
    "name": "Next-Gen AI Finance",
    "category": "Finance",
    "badge": "Moliya",
    "img": "templates-preview/finance_next_gen_ai_finance_powerpoint_templates.jpeg",
    "pptx": "templates/Finance/Next-Gen AI Finance PowerPoint Templates.pptx",
    "desc": "Moliya sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Finance",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "medical_digital_healthcare_powerpoint_templates",
    "name": "Digital Healthcare",
    "category": "Medical",
    "badge": "Tibbiyot",
    "img": "templates-preview/medical_digital_healthcare_powerpoint_templates.jpeg",
    "pptx": "templates/Medical/Digital Healthcare PowerPoint Templates.pptx",
    "desc": "Tibbiyot sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Medical",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "medical_humanity_heartbeat_powerpoint_templates",
    "name": "Humanity Heartbeat",
    "category": "Medical",
    "badge": "Tibbiyot",
    "img": "templates-preview/medical_humanity_heartbeat_powerpoint_templates.jpeg",
    "pptx": "templates/Medical/Humanity Heartbeat PowerPoint Templates.pptx",
    "desc": "Tibbiyot sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Medical",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "medical_mental_health_powerpoint_templates",
    "name": "Mental Health",
    "category": "Medical",
    "badge": "Tibbiyot",
    "img": "templates-preview/medical_mental_health_powerpoint_templates.jpeg",
    "pptx": "templates/Medical/Mental Health PowerPoint Templates.pptx",
    "desc": "Tibbiyot sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Medical",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "medical_modern_healthcare_solutions_powerpoint_templates",
    "name": "Modern Healthcare Solutions",
    "category": "Medical",
    "badge": "Tibbiyot",
    "img": "templates-preview/medical_modern_healthcare_solutions_powerpoint_templates.jpeg",
    "pptx": "templates/Medical/Modern Healthcare Solutions PowerPoint Templates.pptx",
    "desc": "Tibbiyot sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Medical",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "modern_dynamic_abstract_flow_powerpoint_templates",
    "name": "Dynamic Abstract Flow",
    "category": "Modern",
    "badge": "Trend",
    "img": "templates-preview/modern_dynamic_abstract_flow_powerpoint_templates.jpeg",
    "pptx": "templates/Modern/Dynamic Abstract Flow PowerPoint Templates.pptx",
    "desc": "Trend sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Modern",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "modern_luxury_flow_lines_powerpoint_templates",
    "name": "Luxury Flow Lines",
    "category": "Modern",
    "badge": "Trend",
    "img": "templates-preview/modern_luxury_flow_lines_powerpoint_templates.jpeg",
    "pptx": "templates/Modern/Luxury Flow Lines PowerPoint Templates.pptx",
    "desc": "Trend sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Modern",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "modern_mobile_control_drone_powerpoint_templates",
    "name": "Mobile Control Drone",
    "category": "Modern",
    "badge": "Trend",
    "img": "templates-preview/modern_mobile_control_drone_powerpoint_templates.jpeg",
    "pptx": "templates/Modern/Mobile Control Drone PowerPoint Templates.pptx",
    "desc": "Trend sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Modern",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "modern_strategic_corporate_leadership_powerpoint_templates",
    "name": "Strategic corporate Leadership",
    "category": "Modern",
    "badge": "Trend",
    "img": "templates-preview/modern_strategic_corporate_leadership_powerpoint_templates.jpeg",
    "pptx": "templates/Modern/Strategic corporate Leadership PowerPoint Templates.pptx",
    "desc": "Trend sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Modern",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "technology_artificial_intelligence_innovation_powerpoint_templates",
    "name": "Artificial Intelligence Innovation",
    "category": "Technology",
    "badge": "IT & Texnologiya",
    "img": "templates-preview/technology_artificial_intelligence_innovation_powerpoint_templates.jpeg",
    "pptx": "templates/Technology/Artificial Intelligence Innovation PowerPoint Templates.pptx",
    "desc": "IT & Texnologiya sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Technology",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "technology_big_data_massive_flow_powerpoint_templates",
    "name": "Big Data Massive Flow",
    "category": "Technology",
    "badge": "IT & Texnologiya",
    "img": "templates-preview/technology_big_data_massive_flow_powerpoint_templates.jpeg",
    "pptx": "templates/Technology/Big Data Massive Flow PowerPoint Templates.pptx",
    "desc": "IT & Texnologiya sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Technology",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "technology_biometric_authentication_cybersecurity_powerpoint_templates",
    "name": "Biometric Authentication Cybersecurity",
    "category": "Technology",
    "badge": "IT & Texnologiya",
    "img": "templates-preview/technology_biometric_authentication_cybersecurity_powerpoint_templates.jpeg",
    "pptx": "templates/Technology/Biometric Authentication Cybersecurity PowerPoint Templates.pptx",
    "desc": "IT & Texnologiya sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Technology",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "technology_cloud_computing_data_management_powerpoint_templates",
    "name": "Cloud Computing Data Management",
    "category": "Technology",
    "badge": "IT & Texnologiya",
    "img": "templates-preview/technology_cloud_computing_data_management_powerpoint_templates.jpeg",
    "pptx": "templates/Technology/Cloud Computing Data Management PowerPoint Templates.pptx",
    "desc": "IT & Texnologiya sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Technology",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  },
  {
    "id": "technology_social_media_people_powerpoint_templates",
    "name": "Social Media People",
    "category": "Technology",
    "badge": "IT & Texnologiya",
    "img": "templates-preview/technology_social_media_people_powerpoint_templates.jpeg",
    "pptx": "templates/Technology/Social Media People PowerPoint Templates.pptx",
    "desc": "IT & Texnologiya sohasiga ixtisoslashgan rasmiy PowerPoint dizayni. Topic mazmuniga qarab eng kerakli slaydlarni oladi va ortiqcha betlarni tozalab beradi.",
    "tags": [
      "Technology",
      "16:9 HD",
      "PowerPoint",
      "Zamonaviy"
    ]
  }
];

let currentTemplateCategory = 'all';

function openTemplateModal(t) {
  const $modal = document.getElementById('template-modal');
  if (!$modal) return;
  haptic('medium');

  document.getElementById('tmpl-modal-title').textContent = t.name;
  document.getElementById('tmpl-modal-badge').textContent = t.badge;
  document.getElementById('tmpl-modal-desc').textContent = t.desc;

  const $imgWrap = document.getElementById('tmpl-modal-img-wrap');
  if (t.isAi) {
    $imgWrap.innerHTML = `
      <div class="template-modal-ai-box">
        <span class="ai-icon">✨</span>
        <h4 style="font-size:17px;font-weight:700;">Sun'iy intellekt avto-tanlovi</h4>
        <p style="font-size:12px;opacity:0.85;max-width:260px;">Mavzuingiz kiritilishi bilan bot unga eng munosib dizayn uslubini avtomatik tanlab beradi.</p>
      </div>`;
  } else {
    $imgWrap.innerHTML = `<img src="${t.img}" alt="${t.name} namunasi" loading="lazy">`;
  }

  const $tags = document.getElementById('tmpl-modal-tags');
  $tags.innerHTML = (t.tags || []).map(tag => `<span class="template-modal-tag">${esc(tag)}</span>`).join('');

  const $selectBtn = document.getElementById('tmpl-modal-select');
  $selectBtn.onclick = () => {
    state.selectedTemplate = t.id;
    haptic('medium');
    closeTemplateModal();
    updateTemplateActiveUI();
    $input?.focus();
  };

  $modal.classList.remove('hidden');
}

function closeTemplateModal() {
  const $modal = document.getElementById('template-modal');
  if ($modal) $modal.classList.add('hidden');
}

function updateTemplateActiveUI() {
  const t = SLIDE_TEMPLATES.find(x => x.id === (state.selectedTemplate || 'auto')) || SLIDE_TEMPLATES[0];
  const $badge = document.getElementById('template-active-badge');
  if ($badge) $badge.textContent = t.name;

  const $track = document.getElementById('template-scroll');
  if ($track) {
    $track.querySelectorAll('.template-card').forEach(c => {
      const active = c.getAttribute('data-id') === t.id;
      c.classList.toggle('active', active);
      c.setAttribute('aria-checked', String(active));
    });
  }
}

function renderTemplateCards() {
  const $track = document.getElementById('template-scroll');
  if (!$track) return;

  const filtered = currentTemplateCategory === 'all'
    ? SLIDE_TEMPLATES
    : SLIDE_TEMPLATES.filter(t => t.category === 'all' || t.category === currentTemplateCategory);

  $track.innerHTML = filtered.map(t => {
    const isActive = t.id === (state.selectedTemplate || 'auto');
    const preview = t.isAi
      ? `<div class="template-card-ai-preview"><span class="template-ai-icon">✨</span><span class="template-ai-sub">Avtomatik</span></div>`
      : `<img src="${t.img}" alt="${t.name}" loading="lazy">`;
    return `
      <div class="template-card ${isActive ? 'active' : ''}" data-id="${t.id}" role="radio" aria-checked="${isActive}">
        <div class="template-card-preview">
          ${preview}
          <span class="template-card-badge">${t.badge}</span>
          <span class="template-card-check">✓</span>
          <button class="template-card-eye-btn" type="button" data-view-id="${t.id}" aria-label="${t.name} namunasi">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
              <circle cx="12" cy="12" r="3"></circle>
            </svg>
          </button>
        </div>
        <div class="template-card-info">
          <span class="template-card-name">${t.name}</span>
        </div>
      </div>
    `;
  }).join('');

  // Wire card events
  $track.querySelectorAll('.template-card').forEach(card => {
    const id = card.getAttribute('data-id');
    const t = SLIDE_TEMPLATES.find(x => x.id === id);

    const viewBtn = card.querySelector('.template-card-eye-btn');
    if (viewBtn) {
      viewBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (t) openTemplateModal(t);
      });
    }

    card.addEventListener('click', () => {
      state.selectedTemplate = id;
      haptic('light');
      updateTemplateActiveUI();
    });
  });

  updateTemplateActiveUI();
}

function renderTemplateCarousel() {
  const $catTabs = document.getElementById('template-category-tabs');
  if ($catTabs && !$catTabs.dataset.wired) {
    $catTabs.dataset.wired = 'true';
    $catTabs.querySelectorAll('.tmpl-cat-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        haptic('light');
        $catTabs.querySelectorAll('.tmpl-cat-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentTemplateCategory = btn.dataset.cat || 'all';
        renderTemplateCards();
      });
    });
  }

  if (!state.selectedTemplate) state.selectedTemplate = 'auto';
  renderTemplateCards();
}

function showTemplatePicker(show) {
  const $el = document.getElementById('template-carousel');
  if ($el) {
    $el.classList.add('hidden');
  }
}

function buildServiceGrid() {
  $serviceGrid.innerHTML = '';
  SERVICES.forEach((svc, i) => {
    const btn = document.createElement('button');
    btn.className = 'service-card';
    btn.setAttribute('aria-label', svc.label);
    btn.innerHTML = `
      <div class="service-card-icon service-icon--${svc.iconKey}">
        ${icon(svc.iconKey, 22)}
      </div>
      <div class="service-card-body">
        <span class="service-card-label">${esc(svc.label)}</span>
        <span class="service-card-desc">${esc(svc.desc)}</span>
      </div>
      ${svc.ex ? `<span class="service-card-ex" role="button" tabindex="0" aria-label="${esc(svc.label)} namunasini ko'rish">${icon('eye', 16)} Namuna</span>` : ''}
      <span class="service-card-arrow">${icon('arrow-right', 16)}</span>
    `;
    const exBtn = btn.querySelector('.service-card-ex');
    if (exBtn) {
      exBtn.addEventListener('click', e => { e.stopPropagation(); haptic('light'); showExamples(svc); });
      exBtn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); showExamples(svc); } });
    }
    btn.addEventListener('click', () => {
      haptic('medium');
      switchTab('chat');
      showAttachHint();
      showTemplatePicker(svc.key === 'prezentatsiya');
      state.pendingService = svc.key; // sent with the student's first real message; nothing is sent (or charged) by the tap itself
      // Small delay so the tab animation completes
      setTimeout(() => {
        $msgs.querySelector('.empty-state')?.remove();
        const greet = svc.key === 'tahrirlash'
          ? "Tayyor Word (.docx), PDF (.pdf) yoki Slayd (.pptx) faylingizni biriktiring va qaysi joyini o‘zgartirish (yoki Word/PDF ni necha bet kengaytirish) kerakligini yozing:"
          : `${svc.label} tayyorlaymiz. Qaysi mavzuda bo‘lsin? Mavzuni yozing:`;
        $msgs.appendChild(renderBubble('assistant', greet, new Date().toISOString()));
        scrollToBottom();
        $input.focus();
      }, 120);
    });

    // Animate in staggered with Motion if available
    if (!prefersReducedMotion() && window.Motion?.animate) {
      btn.style.opacity = '0';
      setTimeout(() => {
        Motion.animate(btn, { opacity: [0, 1], y: [14, 0] }, {
          duration: 0.22,
          easing: 'ease-out',
        });
      }, i * 40);
    }

    $serviceGrid.appendChild(btn);
  });

  // Hide skeleton
  if ($homeSkeleton) $homeSkeleton.style.display = 'none';
  $serviceGrid.style.display = 'grid';
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   CHAT: BUBBLE RENDERING
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function formatMd(text) {
  let s = esc(text);
  s = s.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*(.*?)\*/g, '<em>$1</em>');
  return s.replace(/\n/g, '<br>');
}

function renderBubble(role, text, ts, atts) {
  const row = document.createElement('div');
  row.className = `msg-row ${role === 'user' ? 'out' : 'in'}`;
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  const chips = (atts && atts.length)
    ? `<div class="bubble-attachments">${atts.map(a => `<span class="bubble-attach-chip">${icon('paperclip', 12)}<span>${esc(a.name)}</span></span>`).join('')}</div>`
    : '';
  bubble.innerHTML = chips +
    (text ? `<span class="bubble-text">${formatMd(text)}</span>` : '') +
    (ts ? `<span class="bubble-time">${fmtTime(ts)}</span>` : '');
  row.appendChild(bubble);
  return row;
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   CHAT: PLAN CARD
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function renderPlanCard(plan, disabled = false) {
  const card = document.createElement('div');
  card.className = 'plan-card';
  card.dataset.planId = plan.id;

  const title = document.createElement('div');
  title.className = 'plan-card-title';
  title.textContent = `Reja: ${KIND_LABELS[plan.json?.kind] || plan.json?.kind || 'Fayl'}`;
  card.appendChild(title);

  const fields = document.createElement('div');
  fields.className = 'plan-fields';
  const json = plan.json || plan; // handle both shapes
  for (const [key, label] of Object.entries(PLAN_FIELD_LABELS)) {
    const val = json[key] || plan[key];
    if (!val) continue;
    const lbl = document.createElement('span');
    lbl.className = 'plan-field-label';
    lbl.textContent = label + ':';
    const valEl = document.createElement('span');
    valEl.className = 'plan-field-value';
    valEl.textContent = key === 'kind' ? (KIND_LABELS[val] || val) : val;
    fields.appendChild(lbl);
    fields.appendChild(valEl);
  }
  card.appendChild(fields);

  const actions = document.createElement('div');
  actions.className = 'plan-actions';

  const isDeck = json.kind === 'prezentatsiya';
  // Presentations: fixed price per size, shown on the button itself (the tap is the confirmation)
  const som = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const ladders = state.me?.ladders || {};
  const kindKey = (state.me?.aliases || {})[json.kind] || json.kind;
  const ladder = ladders[kindKey]; // { ordinary: {unit, sizes}, premium?: {...} } or undefined
  const balance = state.me?.balance ?? 0;
  const usedFree = (state.me?.usedFreeKinds || []).includes(kindKey);
  const isFreeKind = !usedFree;

  const sizeBtn = (tier, size, price, unit) => {
    const b = document.createElement('button');
    const free = !!state.me?.isAdmin || (tier !== 'premium' && isFreeKind);
    b.className = 'btn btn-primary plan-size-btn' + (!free && balance < price ? ' plan-size-low' : '');
    const single = !unit; // krossvord, SWOT, T-chizma: one size, only the price matters
    const labelPrice = state.me?.isAdmin ? 'bepul (admin)' : (tier !== 'premium' && isFreeKind) ? '1-marta bepul' : som(price) + " so'm";
    b.innerHTML = `<span>${single ? 'Boshlash' : size + ' ' + unit}</span><span class="plan-size-price">${labelPrice}</span>`;
    b.disabled = disabled;
    b.addEventListener('click', () => { haptic('medium'); startPlan(plan.id, card, tier, size); });
    return b;
  };

  const startBtn = document.createElement('button');
  startBtn.className = 'btn btn-primary';
  let startLabel;
  if (json.kind === 'tahrirlash') {
    const mods = Number(json.edit_count) || 0;
    const exp = Number(json.expand_pages) || 0;
    const cost = (mods > 0 ? (mods > 3 ? 2000 : 1000) : 0) + exp * 500 || 1000;
    startLabel = state.me?.isAdmin ? ' Boshlash (bepul admin)' : ` Boshlash (${som(cost)} so'm)`;
  } else {
    const startFree = !!state.me?.isAdmin || isFreeKind;
    startLabel = startFree ? ' Boshlash (1-marta bepul)' : ' Boshlash';
  }
  startBtn.innerHTML = icon('arrow-right', 16) + startLabel;
  startBtn.disabled = disabled;
  startBtn.addEventListener('click', () => {
    haptic('medium');
    startPlan(plan.id, card, 'ordinary');
  });

  let sizeBox = null;
  if (ladder) {
    sizeBox = document.createElement('div');
    sizeBox.className = 'plan-sizes';
    const group = (label, tier) => {
      if (!ladder[tier]) return;
      if (label) {
        const h = document.createElement('div');
        h.className = 'plan-sizes-head';
        h.textContent = label;
        sizeBox.appendChild(h);
      }
      const row = document.createElement('div');
      row.className = 'plan-sizes-row';
      const entries = Object.entries(ladder[tier].sizes);
      entries.forEach(([n, p]) => row.appendChild(sizeBtn(tier, Number(n), p, ladder[tier].unit)));
      sizeBox.appendChild(row);

      if (entries.length > 1 && ladder[tier].unit) {
        const bounds = (state.me?.sizeBounds || {})[kindKey] || { min: 5, max: 60 };
        const minS = bounds.min ?? 5, maxS = bounds.max ?? 60;
        const [firstN, firstP] = entries[0];
        const unitRate = Number(firstP) / Number(firstN);
        const calcCustomPrice = n => Math.round((n * unitRate) / 100) * 100;

        const customRow = document.createElement('div');
        customRow.className = 'plan-size-custom';

        const inp = document.createElement('input');
        inp.type = 'number';
        inp.inputMode = 'numeric';
        inp.min = String(minS);
        inp.max = String(maxS);
        inp.placeholder = `Boshqa son (${minS}–${maxS} ${ladder[tier].unit})`;
        inp.className = 'plan-size-input';
        inp.disabled = disabled;

        const goBtn = document.createElement('button');
        goBtn.type = 'button';
        goBtn.className = 'btn btn-primary plan-size-go';
        goBtn.disabled = true;

        const updateGo = () => {
          const raw = parseInt(inp.value, 10);
          if (!raw || raw < 1) {
            goBtn.disabled = true;
            goBtn.textContent = 'Boshlash';
            goBtn.classList.remove('plan-size-low');
            return;
          }
          const clamped = Math.max(minS, Math.min(maxS, raw));
          const price = calcCustomPrice(clamped);
          const free = !!state.me?.isAdmin || (tier !== 'premium' && isFreeKind);
          goBtn.disabled = disabled;
          goBtn.classList.toggle('plan-size-low', !free && balance < price);
          const pTxt = state.me?.isAdmin ? 'bepul (admin)' : (tier !== 'premium' && isFreeKind) ? '1-marta bepul' : som(price) + " so'm";
          goBtn.innerHTML = `<span>${clamped} ${ladder[tier].unit}</span><span class="plan-size-price">${pTxt}</span>`;
        };
        updateGo();
        inp.addEventListener('input', updateGo);
        inp.addEventListener('keydown', e => {
          if (e.key === 'Enter' && !goBtn.disabled) { e.preventDefault(); goBtn.click(); }
        });
        goBtn.addEventListener('click', () => {
          const raw = parseInt(inp.value, 10);
          if (!raw) return;
          const clamped = Math.max(minS, Math.min(maxS, raw));
          haptic('medium');
          startPlan(plan.id, card, tier, clamped);
        });

        customRow.appendChild(inp);
        customRow.appendChild(goBtn);
        sizeBox.appendChild(customRow);
      }
    };
    if (isDeck) { group('⚡ Oddiy — ~2 daqiqa', 'ordinary'); group('💎 Premium — eksklyuziv (admin)', 'premium'); }
    else group(Object.keys(ladder.ordinary.sizes).length > 1 ? 'Hajmni tanlang' : '', 'ordinary');
  }

  const changeBtn = document.createElement('button');
  changeBtn.className = 'btn btn-ghost';
  changeBtn.innerHTML = icon('pen-line', 15) + " O'zgartirish";
  changeBtn.disabled = disabled;
  changeBtn.addEventListener('click', () => {
    haptic('light');
    $input.value = "Rejani o'zgartirmoqchiman: ";
    $input.focus();
    autoGrow($input);
  });

  actions.appendChild(sizeBox || startBtn);
  actions.appendChild(changeBtn);
  if (sizeBox) {
    const note = document.createElement('div');
    note.className = 'plan-tier-note';
    note.textContent = `Balansingiz: ${som(balance)} so'm.` + (isDeck ? ' Premium taqdimot hozir ishlab chiqilmoqda.' : '') + ' Tayyorlanmasa, pul qaytariladi.';
    actions.appendChild(note);
  }
  card.appendChild(actions);

  return card;
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   CHAT: JOB CARD (step checklist)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

/**
 * Map job.status to step states:
 *  queued  → step 0 active, rest pending
 *  running → step 1–2 animate (cycle on timer), step 0 done
 *  done    → all steps done
 *  failed  → step at running mark as failed
 */
function jobStepStates(job) {
  const { status } = job;
  if (status === 'queued') {
    return ['active', 'pending', 'pending', 'pending'];
  }
  if (status === 'running' || status === 'manual_pending') {
    // steps 0,1 done, step 2 active, step 3 pending
    return ['done', 'done', 'active', 'pending'];
  }
  if (status === 'done') {
    return ['done', 'done', 'done', 'done'];
  }
  if (status === 'failed' || status === 'cancelled') {
    return ['done', 'failed', 'pending', 'pending'];
  }
  return ['pending', 'pending', 'pending', 'pending'];
}

function renderJobCard(job) {
  const card = document.createElement('div');
  card.className = `job-card status-${job.status}`;
  card.id = `job-${job.id}`;
  card.dataset.sig = jobSignature(job);

  // Header
  const header = document.createElement('div');
  header.className = 'job-card-header';
  const badge = document.createElement('span');
  badge.className = 'job-kind-badge';
  badge.textContent = KIND_LABELS[job.kind] || job.kind || 'Fayl';
  const titleEl = document.createElement('span');
  titleEl.className = 'job-title';
  titleEl.textContent = job.title || 'Fayl tayyorlanmoqda';
  header.appendChild(badge);
  if (job.tier === 'premium') {
    const prem = document.createElement('span');
    prem.className = 'job-premium-badge';
    prem.textContent = '💎 Premium';
    header.appendChild(prem);
  }
  header.appendChild(titleEl);
  card.appendChild(header);

  // Status row
  const statusRow = document.createElement('div');
  statusRow.className = 'job-status-row';
  const dot = document.createElement('span');
  dot.className = 'job-status-dot';
  const statusText = document.createElement('span');
  statusText.textContent = _jobStatusText(job);
  statusRow.append(dot, statusText);
  card.appendChild(statusRow);

  // Step checklist
  const stepsEl = document.createElement('div');
  stepsEl.className = 'job-steps';
  const stepStates = jobStepStates(job);
  JOB_STEPS.forEach((label, i) => {
    const step = document.createElement('div');
    const st = stepStates[i];
    step.className = `job-step ${st}`;
    const stepDot = document.createElement('div');
    stepDot.className = 'step-dot';
    // Use SVG icons instead of text symbols
    if (st === 'done')   stepDot.innerHTML = icon('check', 10);
    if (st === 'failed') stepDot.innerHTML = icon('x', 10);
    const stepLbl = document.createElement('span');
    stepLbl.textContent = label;
    step.append(stepDot, stepLbl);
    stepsEl.appendChild(step);
  });
  card.appendChild(stepsEl);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'job-actions';

  if (job.status === 'queued' || job.status === 'running') {
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'btn btn-ghost plan-cancel-btn';
    cancelBtn.style.cssText = 'color:#ff4d4f; border:1px solid rgba(255,77,79,0.3); margin-top:8px; width:100%; display:flex; align-items:center; justify-content:center; gap:6px; font-weight:600; cursor:pointer; padding:8px; border-radius:8px;';
    cancelBtn.innerHTML = icon('x', 14) + " To'xtatish (Balansni qaytarish)";
    cancelBtn.addEventListener('click', async () => {
      if (!confirm("Fayl tayyorlashni to'xtatmoqchimisiz? Sarflangan mablag'ingiz balansingizga to'liq qaytariladi.")) return;
      cancelBtn.disabled = true;
      cancelBtn.textContent = "To'xtatilmoqda...";
      const { ok, data } = await apiFetch(`/api/jobs/${job.id}/cancel`, { method: 'POST' });
      if (ok) {
        hapticNotif('success');
        await loadMe();
        card.className = 'job-card status-failed';
        statusText.textContent = "To'xtatildi";
        dot.style.background = '#ff4d4f';
        cancelBtn.remove();
        const msg = document.createElement('div');
        msg.className = 'job-error-msg';
        msg.textContent = "Buyurtma to'xtatildi. Mablag' balansingizga to'liq qaytarildi.";
        card.appendChild(msg);
      } else {
        hapticNotif('error');
        alert(data?.error || "To'xtatishda xatolik yuz berdi");
        cancelBtn.disabled = false;
        cancelBtn.innerHTML = icon('x', 14) + " To'xtatish (Balansni qaytarish)";
      }
    });
    actions.appendChild(cancelBtn);
  }

  if (job.status === 'done' && job.download) {
    const dlBtn = document.createElement('button');
    dlBtn.className = 'btn btn-success';
    dlBtn.innerHTML = icon('download', 16) + ' Yuklab olish';
    dlBtn.addEventListener('click', () => sendFileToChat(job.id));
    actions.appendChild(dlBtn);

    const sentMsg = document.createElement('span');
    sentMsg.style.cssText = 'font-size:12px;color:var(--tg-hint);align-self:center;display:flex;align-items:center;gap:4px';
    sentMsg.innerHTML = icon('send', 13) + ' Telegramga yuborildi';
    actions.appendChild(sentMsg);
  }
  if (job.status === 'failed' || job.status === 'cancelled') {
    const errMsg = document.createElement('div');
    errMsg.className = 'job-error-msg';
    errMsg.textContent = job.status === 'cancelled'
      ? "Buyurtma to'xtatildi. Sarflangan mablag' balansingizga qaytarildi."
      : (job.error ? `Xatolik: ${job.error}` : "Fayl yaratishda xatolik yuz berdi. Qayta urinib ko'ring.");
    card.appendChild(errMsg);
  }
  if (actions.children.length) card.appendChild(actions);

  return card;
}

function _jobStatusText(job) {
  const base = JOB_STATUS_LABELS[job.status] || job.status;
  if (job.status === 'queued' && job.position != null) {
    return `${base} (${job.position}-navbat)`;
  }
  return base;
}

// Only touch the card when something visible changed; replacing it every poll restarted its animations (the "shaking").
function jobSignature(job) {
  return [job.status, job.position, job.error, !!job.download, job.title, jobStepStates(job).join(',')].join('|');
}
function updateJobCard(job) {
  const existing = document.getElementById(`job-${job.id}`);
  if (!existing) return;
  const sig = jobSignature(job);
  if (existing.dataset.sig === sig) return;
  const fresh = renderJobCard(job);
  fresh.dataset.sig = sig;
  fresh.classList.add('no-anim'); // no pop-in again for a card that is already on screen
  existing.replaceWith(fresh);
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   LOAD /api/me
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

async function loadMe() {
  const { ok, data } = await apiFetch('/api/me');
  if (!ok || !data) return;
  state.me = data;
  updateQuota(data.freeLeft, data.freeLimit, data.balance, data.price);

  // Profile name
  const nameEl = document.getElementById('profile-name');
  if (nameEl && data.user?.first_name) {
    nameEl.textContent = data.user.first_name;
  }
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   7-DAY ROLLING HISTORY & IN-PLACE TIMELINE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

const RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days rolling retention

function getStorageKey() {
  const devId = getDevUserId();
  const initId = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
  const uid = devId || initId || state.me?.id || 'guest';
  return 'slayders_history_v2_' + uid;
}

function saveLocalHistory(messages, jobs, plan) {
  try {
    const key = getStorageKey();
    const cutoff = Date.now() - RETENTION_MS;
    // Rolling 7-day retention filter: older than 7 days gets pruned day-by-day
    const validMsgs = (messages || []).filter(m => !m.created_at || new Date(m.created_at).getTime() >= cutoff);
    const validJobs = (jobs || []).filter(j => !j.created_at || new Date(j.created_at).getTime() >= cutoff);
    localStorage.setItem(key, JSON.stringify({
      messages: validMsgs,
      jobs: validJobs,
      plan: plan || null,
      savedAt: Date.now()
    }));
  } catch { /* storage quota or private mode */ }
}

function loadLocalHistory() {
  try {
    const key = getStorageKey();
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const cutoff = Date.now() - RETENTION_MS;
    parsed.messages = (parsed.messages || []).filter(m => !m.created_at || new Date(m.created_at).getTime() >= cutoff);
    parsed.jobs = (parsed.jobs || []).filter(j => !j.created_at || new Date(j.created_at).getTime() >= cutoff);
    return parsed;
  } catch { return null; }
}

function renderTimeline(messages, jobs, plan) {
  $msgs.innerHTML = '';

  // Combine messages and files into an in-place chronological timeline
  const feed = [];
  for (const m of (messages || [])) {
    feed.push({ type: 'message', data: m, time: new Date(m.created_at || 0).getTime() });
  }
  for (const j of (jobs || [])) {
    feed.push({ type: 'job', data: j, time: new Date(j.created_at || 0).getTime() });
  }
  feed.sort((a, b) => a.time - b.time);

  if (feed.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML =
      `<div class="empty-state-icon">${icon('book-open', 40)}</div>` +
      '<div class="empty-state-title">Salom! Men Slayders AI</div>' +
      '<div class="empty-state-sub">Referat, prezentatsiya, esse va boshqalar<br>uchun pastdagi xizmatlardan birini tanlang.</div>' +
      '<div class="starter-chips">' +
      STARTERS.map(t => `<button class="chip" data-text="${esc(t)}">${esc(t.replace(/:\s*$/, ''))}</button>`).join('') +
      '</div>';
    empty.querySelectorAll('.chip').forEach(bindChip);
    $msgs.appendChild(empty);
  } else {
    for (const item of feed) {
      if (item.type === 'message') {
        const msg = item.data;
        $msgs.appendChild(renderBubble(msg.role, msg.text, msg.created_at, msg.attachments));
      } else if (item.type === 'job') {
        const job = item.data;
        $msgs.appendChild(renderJobCard(job));
        if (job.status === 'queued' || job.status === 'running') {
          startPollingJob(job.id);
        }
      }
    }
    showChips();
  }

  if (plan && plan.status === 'proposed') {
    $msgs.appendChild(renderPlanCard(plan, false));
    state.plan = plan;
  }

  scrollToBottom(false);
}

async function loadHistory() {
  // 1. Immediately show cached history so it's always there when returning
  const cached = loadLocalHistory();
  if (cached && ((cached.messages && cached.messages.length) || (cached.jobs && cached.jobs.length))) {
    state.messages = cached.messages || [];
    state.jobs     = cached.jobs || [];
    state.plan     = cached.plan || null;
    renderTimeline(state.messages, state.jobs, state.plan);
    renderFilesList();
  }

  // 2. Fetch fresh 7-day history from server
  const { ok, data } = await apiFetch('/api/history');
  if (!ok || !data) return;

  const { messages, plan, jobs } = data;
  state.messages = messages || [];
  state.plan     = plan || null;
  state.jobs     = jobs || [];

  saveLocalHistory(state.messages, state.jobs, state.plan);
  renderTimeline(state.messages, state.jobs, state.plan);
  renderFilesList();
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   FILES SCREEN
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function renderFilesList() {
  const jobs = state.jobs;
  $filesSkeleton.style.display = 'none';
  $filesList.innerHTML = '';

  if (!jobs || jobs.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML =
      `<div class="empty-state-icon">${icon('folder', 40)}</div>` +
      "<div class=\"empty-state-title\">Hali fayllar yo'q</div>" +
      "<div class=\"empty-state-sub\">Buyurtma bergach fayllar shu yerda ko'rinadi.</div>";
    $filesList.appendChild(empty);
    return;
  }

  // Most recent first
  const sorted = [...jobs].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  sorted.forEach((job, i) => {
    const row = document.createElement('div');
    row.className = 'file-row';
    row.setAttribute('role', 'listitem');

    const iconKey = KIND_ICON[job.kind] || 'file-blank';
    const iconEl = document.createElement('div');
    iconEl.className = `file-icon file-icon--${iconKey}`;
    iconEl.innerHTML = icon(iconKey, 20);

    const info = document.createElement('div');
    info.className = 'file-info';

    const titleEl = document.createElement('div');
    titleEl.className = 'file-title';
    titleEl.textContent = job.title || KIND_LABELS[job.kind] || job.kind || 'Fayl';

    const meta = document.createElement('div');
    meta.className = 'file-meta';
    const dateSpan = document.createElement('span');
    dateSpan.textContent = job.created_at ? fmtDate(job.created_at) : '';
    const statusBadge = document.createElement('span');
    statusBadge.className = `file-status-badge badge-${job.status}`;

    // Small colored dot + label (no emoji)
    const dotSpan = document.createElement('span');
    dotSpan.className = 'badge-dot';
    const lblSpan = document.createElement('span');
    lblSpan.textContent = JOB_STATUS_LABELS[job.status] || job.status;
    statusBadge.append(dotSpan, lblSpan);

    const kindSpan = document.createElement('span');
    kindSpan.textContent = (KIND_LABELS[job.kind] || job.kind || 'Fayl') + (job.tier === 'premium' ? ' · Premium' : '');
    meta.append(kindSpan, dateSpan, statusBadge);
    info.append(titleEl, meta);
    row.append(iconEl, info);

    if (job.status === 'done') {
      const dlBtn = document.createElement('button');
      dlBtn.className = 'file-dl-btn';
      dlBtn.setAttribute('aria-label', 'Yuklab olish');
      dlBtn.innerHTML = icon('download', 18);
      dlBtn.addEventListener('click', () => sendFileToChat(job.id));
      row.appendChild(dlBtn);
    }

    // Animate in with stagger
    if (!prefersReducedMotion() && window.Motion?.animate) {
      row.style.opacity = '0';
      setTimeout(() => {
        Motion.animate(row, { opacity: [0, 1], y: [10, 0] }, { duration: 0.2, easing: 'ease-out' });
      }, i * 50);
    }

    $filesList.appendChild(row);
  });
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   SEND MESSAGE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

async function sendMessage(text, atts = []) {
  if (state.sending || (!text.trim() && !atts.length)) return;
  state.sending = true;
  $sendBtn.disabled = true;
  $input.disabled   = true;
  hideBanner();
  hideChips();

  // Optimistic user bubble
  $msgs.querySelector('.empty-state')?.remove();
  const userTime = new Date().toISOString();
  const userBubble = renderBubble('user', text, userTime, atts);
  $msgs.appendChild(userBubble);
  scrollToBottom();
  showTyping();

  try {
    const { ok, status, data } = await apiFetch('/api/chat', {
      method: 'POST',
      body: JSON.stringify({ text, attachmentIds: atts.map(a => a.id), service: state.pendingService || undefined }),
    });
    hideTyping();

    if (status === 402 && data) {
      hapticNotif('error');
      showBanner(data.error || 'Balans yetarli emas.', 'error');
      updateQuota(data.freeLeft ?? 0, state.me?.freeLimit, data.balance, state.me?.price);
      userBubble.remove();
    } else if (!ok || !data) {
      hapticNotif('error');
      showBanner("Serverda xatolik yuz berdi. Qayta urinib ko'ring.", 'error');
      userBubble.remove();
    } else {
      state.pendingService = null;
      updateQuota(data.freeLeft, state.me?.freeLimit, data.balance, state.me?.price);
      if (data.me) state.me = { ...state.me, ...data.me };

      state.messages.push({ role: 'user', text, created_at: userTime, attachments: atts });
      if (data.reply) {
        const replyTime = new Date().toISOString();
        state.messages.push({ role: 'assistant', text: data.reply, created_at: replyTime });
        $msgs.appendChild(renderBubble('assistant', data.reply, replyTime));
      }
      if (data.plan) {
        state.plan = data.plan;
        document.querySelectorAll('.plan-card').forEach(el => el.remove());
        $msgs.appendChild(renderPlanCard(data.plan, false));
      }
      saveLocalHistory(state.messages, state.jobs, state.plan);
      scrollToBottom();
      showChips();
    }
  } catch {
    hideTyping();
    hapticNotif('error');
    showBanner('Tarmoq xatosi. Internetni tekshiring.', 'error');
    userBubble.remove();
  } finally {
    state.sending    = false;
    $sendBtn.disabled = false;
    $input.disabled   = false;
    $input.focus();
  }
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   START PLAN
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

async function startPlan(planId, cardEl, tier = 'ordinary', size) {
  cardEl?.querySelectorAll('button').forEach(b => { b.disabled = true; });

  const { ok, data, status } = await apiFetch(`/api/plan/${planId}/start`, {
    method: 'POST',
    body: JSON.stringify({ tier, size, templateId: state.selectedTemplate || undefined }),
  });

  if (ok && data?.busy) {
    hapticNotif('error');
    cardEl?.querySelectorAll('.plan-busy-msg, .plan-busy-btn').forEach(e => e.remove());
    showBanner(data.message || "Premium taqdimot hozir ishlab chiqilmoqda. Iltimos, yuqoridagi Oddiy slayd hajmlaridan birini tanlang.", 'info', 4000);
    cardEl?.querySelectorAll('button').forEach(b => { b.disabled = false; });
    return;
  }

  if (!ok || !data) {
    hapticNotif('error');
    showBanner(
      status === 402
        ? (data?.error || 'Balans yetarli emas.')
        : "Rejani boshlashda xatolik. Qayta urinib ko'ring.",
      'error'
    );
    cardEl?.querySelectorAll('button').forEach(b => { b.disabled = false; });
    if (status === 402 && data?.need) openTopup(); // not enough money: straight to the top-up sheet
    return;
  }

  if (data.balance != null) { // the price was taken: show the new balance
    state.me = { ...state.me, balance: data.balance };
    updateQuota(state.me.freeLeft, state.me.freeLimit, data.balance, state.me.price);
  }
  const job = data.job;
  state.jobs.push(job);
  saveLocalHistory(state.messages, state.jobs, state.plan);
  const jobCard = renderJobCard(job);
  cardEl?.replaceWith(jobCard);
  showBanner('Fayl tayyorlanmoqda! Biroz kuting…', 'info', 4000);
  haptic('medium');
  startPollingJob(job.id);
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   JOB POLLING
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function startPollingJob(jobId) {
  if (state.runningJobs[jobId]) return;

  const handle = setInterval(async () => {
    const { ok, data } = await apiFetch(`/api/jobs/${jobId}`);
    if (!ok || !data) return;

    // Update state.jobs entry
    const idx = state.jobs.findIndex(j => j.id === jobId);
    if (idx !== -1) state.jobs[idx] = { ...state.jobs[idx], ...data };
    else state.jobs.push(data);
    saveLocalHistory(state.messages, state.jobs, state.plan);

    updateJobCard({ ...data, download: data.download || null });

    if (data.status === 'done') {
      clearInterval(handle);
      delete state.runningJobs[jobId];
      saveLocalHistory(state.messages, state.jobs, state.plan);
      hapticNotif('success');
      showBanner('Fayl tayyor! Yuklab olishingiz mumkin.', 'info', 6000);
      apiFetch('/api/me').then(res => { if (res.ok && res.data) state.me = res.data; });
      // Also refresh files tab
      renderFilesList();
    } else if (data.status === 'failed') {
      clearInterval(handle);
      delete state.runningJobs[jobId];
      hapticNotif('error');
      showBanner('Fayl tayyorlashda xatolik yuz berdi. Tekin imkoniyatingiz saqlab qolindi — qayta urinib ko‘ring.', 'error', 7000);
      apiFetch('/api/me').then(res => { if (res.ok && res.data) state.me = res.data; });
    }
  }, 5000);

  state.runningJobs[jobId] = handle;
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   INPUT HANDLERS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

$input.addEventListener('input', () => autoGrow($input));
$input.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    handleSend();
  }
});
$sendBtn.addEventListener('click', () => { haptic('medium'); handleSend(); });

function handleSend() {
  hideAttachHint();
  const text = $input.value.trim();
  const pend = state.pendingAttachments;
  if (pend.some(a => !a.id)) { showBanner('Fayllar yuklanmoqda, biroz kuting.', 'info', 2500); return; }
  const atts = pend.map(a => ({ id: a.id, name: a.name }));
  if (!text && !atts.length) return;
  $input.value = '';
  autoGrow($input);
  state.pendingAttachments = [];
  renderAttachChips();
  sendMessage(text, atts);
}

/* ---- Attachments ---- */
const ATTACH_MAX_BYTES = 20 * 1024 * 1024;
const ATTACH_MAX_COUNT = 5;
const ATTACH_EXT = /\.(pdf|docx?|pptx?|txt|jpe?g|png)$/i;

function fmtSize(n) {
  return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
}

function dropAttachment(a) {
  state.pendingAttachments = state.pendingAttachments.filter(x => x !== a);
  renderAttachChips();
}

function renderAttachChips() {
  $attachChips.innerHTML = '';
  $attachChips.classList.toggle('hidden', !state.pendingAttachments.length);
  for (const a of state.pendingAttachments) {
    const chip = document.createElement('div');
    chip.className = 'attach-chip';
    chip.setAttribute('role', 'listitem');
    chip.innerHTML =
      `<span class="attach-chip-name">${esc(a.name)}</span>` +
      `<span class="attach-chip-size">${fmtSize(a.size)}</span>` +
      `<button type="button" class="attach-chip-remove" aria-label="Olib tashlash">${icon('x', 14)}</button>` +
      `<span class="attach-chip-progress" style="width:${a.id ? 100 : a.progress}%"></span>`;
    chip.querySelector('button').addEventListener('click', () => { a.xhr?.abort(); dropAttachment(a); });
    a.bar = chip.querySelector('.attach-chip-progress');
    $attachChips.appendChild(chip);
  }
}

// Files are delivered as Telegram messages: a link download does not work inside the Telegram app.
async function sendFileToChat(jobId) {
  haptic('medium');
  try {
    const { ok, data } = await apiFetch(`/api/jobs/${jobId}/send`, { method: 'POST' });
    if (ok) showBanner('Fayl Telegram chatingizga yuborildi.', 'info', 3000);
    else showBanner(data?.error || 'Faylni yuborib bo\'lmadi.', 'error', 4000);
  } catch {
    showBanner('Tarmoq xatosi. Qayta urinib ko\'ring.', 'error', 4000);
  }
}

function uploadAttachment(a) {
  const fd = new FormData();
  fd.append('file', a.file, a.name);
  const xhr = new XMLHttpRequest();
  a.xhr = xhr;
  xhr.open('POST', API + '/api/upload');
  const h = authHeaders(); delete h['Content-Type']; // browser sets the multipart boundary
  for (const k in h) xhr.setRequestHeader(k, h[k]);
  xhr.upload.onprogress = e => {
    if (!e.lengthComputable) return;
    a.progress = Math.round(e.loaded / e.total * 100);
    if (a.bar) a.bar.style.width = a.progress + '%';
  };
  xhr.onload = () => {
    let d = null; try { d = JSON.parse(xhr.responseText); } catch { /* ignore */ }
    if (xhr.status === 200 && d?.id) { a.id = d.id; renderAttachChips(); }
    else { showBanner(d?.error || 'Fayl yuklanmadi.', 'error', 4000); dropAttachment(a); }
  };
  xhr.onerror = () => { showBanner('Tarmoq xatosi. Fayl yuklanmadi.', 'error', 4000); dropAttachment(a); };
  xhr.send(fd);
}

function addFiles(files) {
  for (const f of files) {
    if (state.pendingAttachments.length >= ATTACH_MAX_COUNT) { showBanner(`Eng ko'pi bilan ${ATTACH_MAX_COUNT} ta fayl.`, 'warn', 3000); break; }
    if (!ATTACH_EXT.test(f.name)) { showBanner(`"${f.name}" turi qo'llab-quvvatlanmaydi.`, 'warn', 3000); continue; }
    if (f.size > ATTACH_MAX_BYTES) { showBanner(`"${f.name}" 20 MB dan katta.`, 'warn', 3000); continue; }
    const a = { file: f, name: f.name, size: f.size, progress: 0, id: null };
    state.pendingAttachments.push(a);
    uploadAttachment(a);
  }
  renderAttachChips();
}

$attachBtn.addEventListener('click', () => {
  hideAttachHint();
  haptic('light');
  $fileInput.click();
});
$attachNoticeClose?.addEventListener('click', () => {
  hideAttachHint();
});
$fileInput.addEventListener('change', () => {
  hideAttachHint();
  addFiles([...$fileInput.files]);
  $fileInput.value = '';
});

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   REFERRAL ACTIONS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

const $refShareBtn = document.getElementById('ref-share-btn');
const $refCopyBtn  = document.getElementById('ref-copy-btn');

$refShareBtn?.addEventListener('click', () => {
  haptic('light');
  const link = state.me?.referral?.link || 'https://t.me/sldrsbot';
  const shareText = encodeURIComponent("Talabalik ishlarini (prezentatsiya, referat, mustaqil ish, esse va b.) sun'iy intellekt orqali tayyorlash uchun ajoyib bot:");
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${shareText}`;
  if (window.Telegram?.WebApp?.openTelegramLink) {
    window.Telegram.WebApp.openTelegramLink(shareUrl);
  } else {
    window.open(shareUrl, '_blank');
  }
});

$refCopyBtn?.addEventListener('click', async () => {
  haptic('light');
  const link = state.me?.referral?.link || 'https://t.me/sldrsbot';
  try {
    await navigator.clipboard.writeText(link);
    showBanner("Referral havolasi nusxalandi!", 'success', 2500);
  } catch {
    const inp = document.createElement('input');
    inp.value = link;
    document.body.appendChild(inp);
    inp.select();
    document.execCommand('copy');
    inp.remove();
    showBanner("Referral havolasi nusxalandi!", 'success', 2500);
  }
});

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   TOP-UP (same rules/messages as the chat: 10 min reservation, own amount min 3000 ending 000)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

const $topupSheet = document.getElementById('topup-sheet');
const $topupBody  = document.getElementById('topup-body');
let topupTimer = null;
const sp = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function closeTopup() {
  clearInterval(topupTimer);
  $topupSheet.classList.add('hidden');
}

async function openTopup() {
  const { data } = await apiFetch('/api/pay/options');
  if (!data) return;
  $topupSheet.classList.remove('hidden');
  $topupBody.innerHTML = `
    <h3>Hisobni to'ldirish</h3>
    <div class="topup-grid">${data.options.map(a => `<button class="btn btn-ghost" data-base="${a}">${sp(a)} so'm</button>`).join('')}</div>
    <div class="topup-own">
      <input id="topup-input" type="text" inputmode="numeric" placeholder="Boshqa summa (so'm)" />
      <button class="btn btn-primary" id="topup-go" type="button">Davom etish</button>
    </div>
    <p class="topup-warn" id="topup-err">🔴 Kamida ${sp(data.min)} so'm, summa 000 bilan tugashi kerak (6545 yoki 8700 kabi summalar qabul qilinmaydi).</p>`;
  $topupBody.querySelectorAll('[data-base]').forEach(b => b.onclick = () => reservePay(Number(b.dataset.base)));
  document.getElementById('topup-go').onclick = () => {
    const raw = document.getElementById('topup-input').value.replace(/[\s,.']/g, '');
    const n = Number(raw);
    const err = !/^\d+$/.test(raw) ? '🔴 Faqat raqam yozing.'
      : n < data.min ? `🔴 Minimal summa ${sp(data.min)} so'm.`
      : n % 1000 ? '🔴 Summa 000 bilan tugashi kerak (masalan 6000, 15000).' : '';
    if (err) { document.getElementById('topup-err').textContent = err; return; }
    reservePay(n);
  };
}

async function reservePay(base) {
  const { ok, data } = await apiFetch('/api/pay/reserve', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ base }),
  });
  if (!ok) { document.getElementById('topup-err').textContent = '🔴 ' + (data?.error || 'Xatolik'); return; }
  showPay(data);
}

function showPay(p) {
  const admin = p.admin ? ` @${esc(p.admin)}` : '';
  $topupBody.innerHTML = `
    <h3>To'lov ma'lumotlari</h3>
    <p>💰 <b>Aniq summa:</b> <code>${p.amount}</code> (${sp(p.amount)} so'm)</p>
    <p>💳 <b>Karta raqami:</b> <code>${esc(p.card)}</code></p>
    <p>👤 <b>Karta egasi:</b> ${esc(p.owner)}</p>
    <p>⏱ Bu summa siz uchun <b id="topup-left"></b> band qilingan.</p>
    <p>🎁 Balansingizga <b>${sp(p.base)} so'm</b> qo'shiladi.</p>
    <p class="topup-warn">🔴 <b>DIQQAT!</b> Aniq <b>${sp(p.amount)} so'm</b> yuborsangiz, to'lov darhol avtomatik tasdiqlanadi.</p>
    <p class="topup-warn">🔴 Aniq summani yubormasangiz yoki vaqt tugagach yuborsangiz, to'lov avtomatik tasdiqlanmaydi — adminga yozing:${admin}</p>
    <div class="topup-own"><button class="btn btn-primary" id="topup-check" type="button">To'lovni tekshirish</button>
    <button class="btn btn-secondary" id="topup-cancel" type="button">Bekor qilish</button></div>
    <p id="topup-status" class="topup-status"></p>`;
  const status = document.getElementById('topup-status');
  const tick = () => {
    const s = Math.max(0, Math.round((p.expiresAt - Date.now()) / 1000));
    document.getElementById('topup-left').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const check = async () => {
    const { data } = await apiFetch('/api/pay/' + p.id);
    if (!data) return;
    if (data.status === 'paid') {
      clearInterval(topupTimer);
      status.textContent = `🎉 To'lov tasdiqlandi! Balans: ${sp(data.balance)} so'm`;
      loadMe();
    } else if (data.status !== 'pending') {
      clearInterval(topupTimer);
      status.textContent = '⌛ Summaning muddati tugadi. Yangisini oling.';
    } else if (Date.now() < p.expiresAt) {
      status.textContent = '⏳ To\'lov hali kelmadi.';
    }
  };
  tick(); clearInterval(topupTimer);
  topupTimer = setInterval(() => { tick(); check(); }, 5000);
  document.getElementById('topup-check').onclick = check;
  document.getElementById('topup-cancel').onclick = async () => {
    await apiFetch(`/api/pay/${p.id}/cancel`, { method: 'POST' });
    closeTopup();
  };
}

document.getElementById('topup-open').addEventListener('click', openTopup);
document.getElementById('topup-close').addEventListener('click', closeTopup);

const PREMIUM_SAMPLES = [
  { title: 'Car Cards', slides: 5, file: 'samples/premium/car-cards.pptx', thumb: 'samples/premium/car-cards.jpg', tag: 'Avto • Animatsiya' },
  { title: 'Fighter Jet', slides: 5, file: 'samples/premium/fighter-jet.pptx', thumb: 'samples/premium/fighter-jet.jpg', tag: 'Texnika • 3D effekt' },
  { title: 'Nescafe', slides: 20, file: 'samples/premium/nescafe.pptx', thumb: 'samples/premium/nescafe.jpg', tag: 'Brend • Marketing' },
  { title: 'Rang psixologiyasi', slides: 10, file: 'samples/premium/rang-psixologiyasi.pptx', thumb: 'samples/premium/rang-psixologiyasi.jpg', tag: 'Psixologiya • Dizayn' },
  { title: "Sun'iy intellekt xavflari", slides: 10, file: 'samples/premium/suniy-intellekt.pptx', thumb: 'samples/premium/suniy-intellekt.jpg', tag: 'Texnologiya • AI' },
];

function buildPremiumSamples() {
  const grid = document.getElementById('premium-samples-grid');
  if (!grid || grid.dataset.built) return;
  grid.dataset.built = '1';
  grid.innerHTML = '';
  for (const s of PREMIUM_SAMPLES) {
    const card = document.createElement('div');
    card.className = 'premium-card';
    card.innerHTML = `
      <div class="premium-thumb-wrap">
        <img class="premium-thumb" src="${s.thumb}" alt="${s.title}" loading="lazy" />
        <span class="premium-slide-badge">${s.slides} slayd</span>
      </div>
      <div class="premium-card-body">
        <div class="premium-card-tag">${s.tag}</div>
        <div class="premium-card-title">${s.title}</div>
        <div class="premium-card-actions">
          <a class="btn btn-ghost premium-dl-btn" href="${s.file}" download>📥 Yuklab olish (.pptx)</a>
          <button type="button" class="btn btn-primary premium-order-btn">💎 Buyurtma berish</button>
        </div>
      </div>`;
    card.querySelector('.premium-order-btn').addEventListener('click', () => {
      haptic('medium');
      switchTab('chat');
      $input.value = `Premium prezentatsiya tayyorla (namuna: ${s.title}). Mavzu: `;
      $input.focus();
      autoGrow($input);
    });
    grid.appendChild(card);
  }
  const homeBanner = document.getElementById('premium-home-banner');
  if (homeBanner && !homeBanner.dataset.bound) {
    homeBanner.dataset.bound = '1';
    homeBanner.addEventListener('click', () => { haptic('light'); switchTab('premium'); });
  }
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   INIT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

async function init() {
  const tg = window.Telegram?.WebApp;
  if (tg) {
    tg.ready();
    tg.expand();
    // Owner: on computers open full screen (Telegram can't make the desktop popup just taller); phones stay expanded.
    if (['tdesktop', 'macos', 'weba', 'webk', 'web'].includes(tg.platform) && tg.isVersionAtLeast?.('8.0')) {
      try { tg.requestFullscreen(); } catch (e) { /* older clients: keep the normal window */ }
    }
    applyTheme();
    tg.onEvent('themeChanged', applyTheme);
  }

  // Build home grid immediately (no API needed)
  buildServiceGrid();
  buildPremiumSamples();

  // Parallel API calls
  await Promise.all([loadMe(), loadHistory()]);

  // Show correct initial tab (silent so no double-switch)
  const params = new URLSearchParams(location.search);
  const qPlan = params.get('plan');
  const qAction = params.get('action');
  const qJobId = params.get('jobId');
  const qTo = params.get('to');

  if (qAction === 'edit' && qJobId) {
    switchTab('chat', { silent: true });
    try {
      const st = await api('POST', '/api/jobs/' + encodeURIComponent(qJobId) + '/stage', { preferDocx: true });
      state.pendingAttachments.push({ id: st.id, name: st.name, size: st.size });
      renderAttachments();
      showBanner(`✏️ Tahrirlash rejimi: "${st.name}" biriktirildi. Faqat nimani o'zgartirish kerakligini yozing.`, 'info', 6000);
      $input.value = 'Tahrirlash: ';
      $input.focus();
      autoGrow($input);
    } catch (e) {
      showBanner(e.message || 'Faylni biriktirib bo‘lmadi', 'err', 4000);
    }
  } else if (qAction === 'convert' && qJobId && qTo) {
    switchTab('chat', { silent: true });
    try {
      const st = await api('POST', '/api/jobs/' + encodeURIComponent(qJobId) + '/stage', {});
      const targetLabel = KIND_LABELS[qTo] || qTo;
      await sendMessage(`Ushbu fayl asosida ${targetLabel} tayyorla`, [{ id: st.id, name: st.name, size: st.size }]);
    } catch (e) {
      showBanner(e.message || 'Faylni o‘tkazib bo‘lmadi', 'err', 4000);
    }
  } else if (qPlan) {
    switchTab('chat', { silent: true });
    setTimeout(() => {
      const card = document.querySelector(`[data-plan-id="${qPlan}"]`);
      if (card) card.scrollIntoView({ behavior: 'smooth' });
    }, 350);
  } else {
    switchTab('home', { silent: true });
  }
}

init();
