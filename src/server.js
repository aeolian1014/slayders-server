'use strict';
// src/server.js — Entry point: env → db → limits → express → auth → routes → bot → tunnel → queue

const fs   = require('node:fs');
const path = require('node:path');
const http = require('node:http');

// ── 1. Own .env parser (no dotenv) ──────────────────────────────────────────
const ENV_PATH = process.env.ENV_FILE
  ? path.resolve(__dirname, '..', process.env.ENV_FILE)
  : path.join(__dirname, '..', '.env');
function loadEnv(filePath) {
  try {
    const lines = fs.readFileSync(filePath, 'utf8').split('\n');
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      const val = line.slice(eqIdx + 1).trim();
      if (key && !(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch {
    // .env not found — use environment defaults
  }
}
loadEnv(ENV_PATH);

// ── 1b. ADMIN_KEY auto-generation ────────────────────────────────────────────
// If ADMIN_KEY is missing or empty, generate a 32-hex string and persist it.
(function ensureAdminKey() {
  if (!process.env.ADMIN_KEY) {
    const crypto = require('node:crypto');
    const newKey = crypto.randomBytes(16).toString('hex'); // 32 hex chars
    process.env.ADMIN_KEY = newKey;
    // Append/update ADMIN_KEY in .env file
    try {
      let content = '';
      try { content = fs.readFileSync(ENV_PATH, 'utf8'); } catch { /* file may not exist */ }
      if (/^ADMIN_KEY=/m.test(content)) {
        // Replace the existing (empty) line
        content = content.replace(/^ADMIN_KEY=.*$/m, `ADMIN_KEY=${newKey}`);
      } else {
        content = content.trimEnd() + `\nADMIN_KEY=${newKey}\n`;
      }
      fs.writeFileSync(ENV_PATH, content, 'utf8');
    } catch (e) {
      // If we can't write, still continue — key is set in process.env
    }
  }
})();

// ── 2. Logger ────────────────────────────────────────────────────────────────
const LOGS_DIR  = path.join(__dirname, '..', 'logs');
const LOG_FILE  = path.join(LOGS_DIR, 'server.log');
fs.mkdirSync(LOGS_DIR, { recursive: true });

function log(...args) {
  const ts  = new Date().toISOString();
  const msg = `[${ts}] ${args.join(' ')}`;
  console.log(msg);
  try { fs.appendFileSync(LOG_FILE, msg + '\n'); } catch { /* ignore */ }
}

log('=== talaba-bot starting ===');

// ── 3. DB & limits ──────────────────────────────────────────────────────────
const db     = require('./db');
const limits = require('./limits');
limits.reloadEnv();

// ── 4. Express ───────────────────────────────────────────────────────────────
const express = require('express');
const app = express();

// The Mini App is served from GitHub Pages, so the API is cross-origin.
const WEBAPP_ORIGIN = 'https://aeolian1014.github.io';
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && (origin === WEBAPP_ORIGIN || origin.endsWith('.github.io') || origin.includes('localhost') || origin.includes('127.0.0.1'))) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Headers', 'Content-Type, X-Init-Data, X-Dev-User, X-Admin-Key');
    res.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.set('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

app.use(express.json({ limit: '1mb' }));

// Static: serve public/
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
app.use(express.static(PUBLIC_DIR));

// Public health check for uptime keep-alive pingers
app.get('/api/health', (req, res) => {
  res.json({ ok: true, ts: Date.now() });
});

// Telegram webhook receiver (wakes Render automatically on any incoming Telegram message)
let _webhookHandler = null;
app.post('/telegram-webhook', (req, res, next) => {
  if (!_webhookHandler) return res.sendStatus(503);
  return _webhookHandler(req, res, next);
});

// ── 5. Auth middleware ───────────────────────────────────────────────────────
const { verifyInitData } = require('./telegram-auth');
const BOT_TOKEN = process.env.BOT_TOKEN || '';
const IS_DEV    = process.env.DEV === '1';

function authMiddleware(req, res, next) {
  // Dev bypass (also allowed for ADMIN_ID in browser preview)
  const devUser = req.headers['x-dev-user'];
  const adminIdStr = (process.env.ADMIN_ID || '1315489790').trim();
  if (IS_DEV || (devUser && devUser === adminIdStr)) {
    if (devUser) {
      const id = parseInt(devUser, 10);
      if (!isNaN(id)) {
        req.userId = id;
        req.devMode = true;
        // Ensure user exists in DB
        limits.getUser(id, 'DevUser', 'devuser');
        return next();
      }
    }
  }

  const initData = req.headers['x-init-data'] || '';
  if (!BOT_TOKEN) {
    return res.status(401).json({ error: 'Server sozlanmagan: BOT_TOKEN yo\'q' });
  }

  const { ok, userId } = verifyInitData(initData, BOT_TOKEN);
  if (!ok || !userId) {
    return res.status(401).json({ error: 'Autentifikatsiya muvaffaqiyatsiz' });
  }

  req.userId = userId;
  next();
}

// Bank-SMS forwarder (direct): POST /sms?key=<SMS_SECRET> with the SMS text. Needs a stable URL, so ntfy (below) is the main path.
app.post('/sms', async (req, res) => {
  const key = String(req.query.key || '');
  if (!process.env.SMS_SECRET || key !== process.env.SMS_SECRET) return res.sendStatus(403);
  const b = req.body || {};
  const p = require('./payments').confirmText(b.text || b.message || b.body || JSON.stringify(b));
  if (p) await require('./bot').notifyPaid(p);
  res.send(p ? 'ok' : 'no match');
});

// Admin routes — mounted BEFORE general auth so adminAuth handles its own verification
app.use('/api/admin', require('./admin'));

// Apply auth to all /api/* routes
app.use('/api', authMiddleware);

// ── 6. Routes ────────────────────────────────────────────────────────────────
const { chat }          = require('./chat');
const { enqueueJob, getQueuePosition, premiumBusy } = require('./jobs');
const { LADDERS, ladderFor, nearestSize, priceFor, sizeText, clampCustomSize } = require('./pricing');

// GET /api/me
app.get('/api/me', (req, res) => {
  const user = db.getUser(req.userId);
  if (!user) return res.status(404).json({ error: 'Foydalanuvchi topilmadi' });

  const freeLimit = limits.getFreeLimit();
  const freeLeft  = Math.max(0, freeLimit - user.used_today);

  const botUsername = process.env.BOT_USERNAME || 'sldrsbot';
  const refStats = db.getReferralStats(req.userId);

  res.json({
    user: { id: user.id, first_name: user.first_name },
    freeLeft,
    freeLimit,
    balance: user.balance,
    price: limits.getMsgPrice(),
    isAdmin: require('./admins').isAdmin(req.userId),
    ladders: LADDERS, // per kind: sizes and so'm (presentations also have a premium tier)
    aliases: { boshqa: 'mustaqil_ish', mini_esse: 'esse', asoslangan_esse: 'esse' },
    sizeBounds: require('./pricing').SIZE_BOUNDS,
    usedFreeKinds: db.getUsedFreeKinds(req.userId),
    referral: {
      count: refStats.count,
      credits: refStats.credits,
      nextIn: refStats.nextIn,
      link: `https://t.me/${botUsername}?start=ref_${req.userId}`,
    },
  });
});

// ── Payments (Mini App side; the chat side lives in bot.js) ──
const pay = require('./payments');
const payView = p => ({
  id: p.id, base: p.base, amount: p.amount, status: p.status, expiresAt: p.expires_at,
  card: process.env.CARD_NUMBER, owner: process.env.CARD_OWNER, admin: process.env.ADMIN_USERNAME || '',
});

app.get('/api/pay/options', (req, res) => {
  res.json({ options: pay.OPTIONS, min: pay.MIN_CUSTOM, reserveMin: pay.RESERVE_MIN });
});

app.post('/api/pay/reserve', async (req, res) => {
  const base = Number(req.body?.base);
  if (!pay.OPTIONS.includes(base) && (!Number.isInteger(base) || pay.customError(String(base)))) {
    return res.status(400).json({ error: pay.customError(String(req.body?.base ?? '')) || 'Noto\'g\'ri summa' });
  }
  const p = await pay.reserve(req.userId, base);
  if (!p) return res.status(503).json({ error: 'Hozir barcha to\'lov summalari band. Bir necha daqiqadan keyin urinib ko\'ring.' });
  res.json(payView(p));
});

app.get('/api/pay/:id', (req, res) => {
  const p = pay.get(Number(req.params.id));
  if (!p || p.user_id !== req.userId) return res.status(404).json({ error: 'Topilmadi' });
  res.json({ ...payView(p), balance: db.getUser(req.userId).balance });
});

app.post('/api/pay/:id/cancel', (req, res) => {
  pay.cancel(Number(req.params.id), req.userId);
  res.json({ ok: true });
});

// POST /api/upload  (multipart, one file per request)
const busboy = require('busboy');
const UPLOAD_ROOT = path.join(__dirname, '..', 'data', 'uploads');
const UPLOAD_EXT  = /\.(pdf|docx?|pptx?|txt|jpe?g|png)$/i;
const MAX_UPLOAD  = 20 * 1024 * 1024;

app.post('/api/upload', (req, res) => {
  let bb;
  try {
    bb = busboy({ headers: req.headers, limits: { files: 1, fileSize: MAX_UPLOAD } });
  } catch {
    return res.status(400).json({ error: 'Fayl yuborilmadi' });
  }
  let done = false, gotFile = false;
  const fail = (code, error) => { if (!done) { done = true; res.status(code).json({ error }); } };

  bb.on('file', (field, stream, info) => {
    gotFile = true;
    const name = path.basename(String(info.filename || '').replace(/\\/g, '/')).replace(/[^\w.\- ()]/g, '_').slice(-80) || 'file';
    if (!UPLOAD_EXT.test(name)) { stream.resume(); return fail(400, "Fayl turi qo'llab-quvvatlanmaydi"); }
    const dir = path.join(UPLOAD_ROOT, String(req.userId));
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, require('node:crypto').randomBytes(6).toString('hex') + '-' + name);
    const out = fs.createWriteStream(filePath);
    let size = 0, tooBig = false;
    stream.on('data', d => { size += d.length; });
    stream.on('limit', () => { tooBig = true; });
    stream.pipe(out);
    out.on('close', () => {
      if (done || tooBig || !size) {
        fs.rm(filePath, { force: true }, () => {});
        return fail(tooBig ? 413 : 400, tooBig ? 'Fayl 20 MB dan katta' : "Fayl bo'sh");
      }
      done = true;
      const id = db.addAttachment(req.userId, name, filePath, info.mimeType || '', size);
      res.json({ id, name, size });
    });
    out.on('error', () => fail(500, "Faylni saqlab bo'lmadi"));
  });
  bb.on('error', () => fail(400, 'Yuklashda xatolik'));
  bb.on('close', () => { if (!gotFile) fail(400, 'Fayl yuborilmadi'); });
  req.pipe(bb);
});

// the name of a presentation / paper: the plan's title, else its topic
function jobTitle(j) {
  try { const p = db.getPlanById(j.plan_id); return String((p && p.json && (p.json.title || p.json.topic)) || '').slice(0, 120); } catch { return ''; }
}

// GET /api/history
app.get('/api/history', (req, res) => {
  const messages = db.getHistory(req.userId);
  const plan     = db.getLatestProposedPlan(req.userId);
  const jobRows  = db.getUserJobs(req.userId);

  const jobs = jobRows.map(j => ({
    id:         j.id,
    kind:       j.kind,
    status:     j.status,
    tier:       j.tier || 'ordinary',
    title:      jobTitle(j),
    created_at: j.created_at,
  }));

  res.json({
    messages: messages.map(m => {
      let atts;
      if (m.attachment_ids) {
        let ids = []; try { ids = JSON.parse(m.attachment_ids); } catch { /* ignore */ }
        atts = db.getAttachments(req.userId, ids).map(a => ({ id: a.id, name: a.name, size: a.size }));
      }
      return { role: m.role, text: m.text, created_at: m.created_at, attachments: atts };
    }),
    plan: plan ? { id: plan.id, ...plan.json, status: plan.status } : null,
    jobs,
  });
});

// POST /api/chat
app.post('/api/chat', async (req, res) => {
  const text = String(req.body.text || '').trim();
  const rawIds = Array.isArray(req.body.attachmentIds) ? req.body.attachmentIds.slice(0, 5) : [];
  const attachments = db.getAttachments(req.userId, rawIds.map(Number));
  if (attachments.length !== rawIds.length) return res.status(400).json({ error: 'Biriktirilgan fayl topilmadi' });

  if (!text && !attachments.length) return res.status(400).json({ error: 'Matn bo\'sh bo\'lmasligi kerak' });
  if (text.length > 2000) return res.status(400).json({ error: 'Matn 2000 ta belgidan oshmasligi kerak' });

  // Ensure user exists, reset day if needed
  limits.getUser(req.userId, '', '');

  const charge = limits.checkAndCharge(req.userId);
  if (!charge.allowed) {
    return res.status(402).json({
      error: 'Bepul xabarlar tugadi va balans yetarli emas. Ertaga yana 100 ta bepul xabar beriladi.',
      freeLeft: 0,
      balance: charge.balance,
    });
  }

  try {
    const { reply, plan } = await chat(req.userId, text, attachments, String(req.body.service || ''));

    // If plan produced, save to DB
    let planObj = null;
    if (plan) {
      // Plan attachments come only from this user's recent uploads, never from the model output.
      const since = [new Date(Date.now() - 10 * 60000).toISOString(), db.getLastPlanTime(req.userId) || ''].sort().pop();
      plan.attachments = [...new Set(db.getAttachmentIdsSince(req.userId, since))];
      const planId = db.addPlan(req.userId, plan);
      planObj = { id: planId, ...plan };
    }

    // Mark the user message as charged if balance was deducted
    if (charge.charged) {
      db.setLastMessageCharged(req.userId);
    }

    const user = db.getUser(req.userId);
    const freeLimit = limits.getFreeLimit();

    res.json({
      reply,
      plan: planObj,
      freeLeft: Math.max(0, freeLimit - (user?.used_today ?? 0)),
      balance:  user?.balance ?? 0,
      charged:  charge.charged,
    });
  } catch (err) {
    log('[/api/chat] Error:', err.message);
    res.status(500).json({ error: 'Server xatoligi: ' + err.message });
  }
});

// POST /api/plan/:id/start
app.post('/api/plan/:id/start', (req, res) => {
  const planId = parseInt(req.params.id, 10);
  const plan   = db.getPlanById(planId);

  if (!plan) return res.status(404).json({ error: 'Reja topilmadi' });
  if (plan.user_id !== req.userId) return res.status(403).json({ error: 'Ruxsat yo\'q' });
  if (plan.status !== 'proposed') {
    return res.status(400).json({ error: 'Reja allaqachon boshlangan yoki bekor qilingan' });
  }

  const tier = req.body?.tier === 'premium' && plan.json.kind === 'prezentatsiya' ? 'premium' : 'ordinary';
  // Owner 2026-11-01: premium decks switched off (code kept) until the redesign is fixed.
  if (tier === 'premium') {
    return res.json({ busy: true, message: '💎 Premium taqdimot hozir ishlab chiqilmoqda, tez orada ishga tushadi! Hozircha oddiy taqdimotdan foydalaning.' });
  }
  if (tier === 'premium' && premiumBusy()) {
    return res.json({ busy: true, message: 'Premium serverga yuklanishlar ko‘p bo‘lmoqda, iltimos, keyinroq urinib ko‘ring.' });
  }

  // Every kind has fixed prices by size; the money is taken here, and given back if the file cannot be made.
  let price = 0, slides = 0;
  let usedRefCredit = false;
  const ladder = ladderFor(plan.json.kind, tier);
  if (plan.json.kind === 'tahrirlash') {
    const isAdmin = require('./admins').isAdmin(req.userId);
    const { editPrice } = require('./pricing');
    price = isAdmin ? 0 : editPrice(plan.json.edit_count, plan.json.expand_pages);
    const user = db.getUser(req.userId);
    if (!user || user.balance < price) {
      return res.status(402).json({
        error: `Balans yetarli emas. Kerak: ${price.toLocaleString('ru-RU')} so'm, balansingizda: ${(user ? user.balance : 0).toLocaleString('ru-RU')} so'm.`,
        need: price, balance: user ? user.balance : 0,
      });
    }
    if (price > 0) db.adjustUserBalance(req.userId, -price);
  } else if (ladder) {
    const kind = plan.json.kind;
    const asked = parseInt(req.body?.size, 10);
    slides = asked > 0 ? clampCustomSize(kind, tier, asked) : nearestSize(kind, tier, plan.json.size);
    const isAdmin = require('./admins').isAdmin(req.userId);
    const isKindFree = tier !== 'premium' && !db.hasUsedFreeForKind(req.userId, kind); // first successful done file of each kind (ordinary) is free!
    const refCredits = db.getReferralCredits(req.userId);

    let isFree = false;
    if (isAdmin || isKindFree) {
      isFree = true;
    } else if (refCredits > 0) {
      isFree = true;
      usedRefCredit = true;
    }

    price = isFree ? 0 : priceFor(kind, tier, slides);
    const user = db.getUser(req.userId);
    if (!user || user.balance < price) {
      return res.status(402).json({
        error: `Balans yetarli emas. Kerak: ${price.toLocaleString('ru-RU')} so'm, balansingizda: ${(user ? user.balance : 0).toLocaleString('ru-RU')} so'm.`,
        need: price, balance: user ? user.balance : 0,
      });
    }
    // no await between the check and the charge, so two quick taps cannot both pass
    if (price > 0) {
      db.adjustUserBalance(req.userId, -price);
    } else if (usedRefCredit) {
      db.useReferralCredit(req.userId);
    }
    const templateId = req.body?.templateId || req.body?.template || plan.json?.templateId || null;
    db.db.prepare('UPDATE plans SET json=? WHERE id=?').run(JSON.stringify({
      ...plan.json,
      size: sizeText(kind, tier, slides) || plan.json.size,
      templateId
    }), planId);
  }

  db.setPlanStatus(planId, 'started');

  const job = enqueueJob(req.userId, planId, plan.json.kind || 'boshqa', tier, price, usedRefCredit);

  res.json({ job: { ...job, kind: plan.json.kind, title: jobTitle({ plan_id: planId }) }, balance: (db.getUser(req.userId) || {}).balance, charged: price });
});

// GET /api/jobs/:id
app.get('/api/jobs/:id', (req, res) => {
  const job = db.getJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'Ish topilmadi' });
  if (job.user_id !== req.userId) return res.status(403).json({ error: 'Ruxsat yo\'q' });

  const position = job.status === 'queued' ? getQueuePosition(job.id) : 0;
  const download = job.status === 'done' ? `/api/jobs/${job.id}/file` : undefined;

  res.json({
    id:       job.id,
    kind:     job.kind,
    title:    jobTitle(job),
    status:   job.status,
    tier:     job.tier || 'ordinary',
    position,
    error:    job.error,
    download,
  });
});

// POST /api/jobs/:id/send — resend the finished file into the user's Telegram chat
app.post('/api/jobs/:id/send', async (req, res) => {
  const job = db.getJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'Ish topilmadi' });
  if (job.user_id !== req.userId) return res.status(403).json({ error: 'Ruxsat yo\'q' });
  if (job.status !== 'done' || !job.file_path || !fs.existsSync(job.file_path)) {
    return res.status(404).json({ error: 'Fayl hali tayyor emas' });
  }
  const b = require('./bot').getBot();
  if (!b) return res.status(503).json({ error: 'Bot ishlamayapti' });
  try {
    const { deliverFile } = require('./jobs');
    await deliverFile(req.userId, job.file_path, jobTitle(job), job.id, job.kind);
    res.json({ ok: true });
  } catch (err) {
    log('[send] failed:', err.message);
    res.status(500).json({ error: 'Faylni yuborib bo\'lmadi' });
  }
});

// GET /api/jobs/:id/file
app.get('/api/jobs/:id/file', (req, res) => {
  const job = db.getJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'Ish topilmadi' });
  if (job.user_id !== req.userId) return res.status(403).json({ error: 'Ruxsat yo\'q' });
  if (job.status !== 'done' || !job.file_path) {
    return res.status(404).json({ error: 'Fayl hali tayyor emas' });
  }
  let targetFile = job.file_path;
  if (req.query.format === 'docx') {
    const docxPath = job.file_path.replace(/\.pdf$/i, '.docx');
    if (fs.existsSync(docxPath)) targetFile = docxPath;
  }
  if (!fs.existsSync(targetFile)) {
    return res.status(404).json({ error: 'Fayl topilmadi' });
  }

  res.download(targetFile);
});

// POST /api/jobs/:id/stage — copy a completed job's output file into uploads/ as an attachment
app.post('/api/jobs/:id/stage', (req, res) => {
  const job = db.getJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'Ish topilmadi' });
  if (job.user_id !== req.userId) return res.status(403).json({ error: 'Ruxsat yo\'q' });
  if (job.status !== 'done' || !job.file_path) {
    return res.status(404).json({ error: 'Fayl hali tayyor emas' });
  }
  let targetFile = job.file_path;
  if (req.body?.preferDocx) {
    const docxPath = job.file_path.replace(/\.pdf$/i, '.docx');
    if (fs.existsSync(docxPath)) targetFile = docxPath;
  }
  if (!fs.existsSync(targetFile)) {
    return res.status(404).json({ error: 'Asl fayl topilmadi' });
  }
  const userDir = path.join(UPLOAD_ROOT, String(req.userId));
  fs.mkdirSync(userDir, { recursive: true });
  const baseName = path.basename(targetFile).replace(/^[a-f0-9]+-/, '');
  const destPath = path.join(userDir, `${Date.now()}-${baseName}`);
  fs.copyFileSync(targetFile, destPath);
  const size = fs.statSync(destPath).size;
  const ext = path.extname(destPath).toLowerCase();
  const mime = ext === '.pdf' ? 'application/pdf'
    : ext === '.docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    : ext === '.pptx' ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    : 'application/octet-stream';
  const id = db.addAttachment(req.userId, baseName, destPath, mime, size);
  res.json({ id, name: baseName, size, kind: job.kind });
});

// POST /api/jobs/:id/cancel — stop running/queued job and refund money/credits
app.post('/api/jobs/:id/cancel', async (req, res) => {
  const { cancelJob } = require('./jobs');
  const result = await cancelJob(req.params.id, req.userId);
  if (!result.ok) return res.status(400).json({ error: result.error });
  const user = db.getUser(req.userId);
  res.json({ ok: true, refunded: result.refunded, balance: user?.balance ?? 0 });
});

// ── 7. Start HTTP server ─────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '8787', 10);
const server = http.createServer(app);
server.listen(PORT, () => {
  log(`HTTP server listening on port ${PORT}`);
});

// ── 8. Bot + Tunnel ──────────────────────────────────────────────────────────
const { createBot, setTunnelUrl } = require('./bot');
const { setBot } = require('./jobs');

let bot = null;

if (process.env.PAY_NTFY_TOPIC) {
  require('./payments').listenNtfy(process.env.PAY_NTFY_TOPIC, p => require('./bot').notifyPaid(p), log);
}

if (!BOT_TOKEN) {
  log('BOT_TOKEN yo\'q — bot va tunnel o\'tkazib yuborildi');
} else {
  (async () => {
    // Start tunnel or use cloud URL
    try {
      let tunnelUrl = process.env.RENDER_EXTERNAL_URL || process.env.CLOUD_URL
        || (process.env.RENDER ? 'https://slayders-server.onrender.com' : null)
        || (process.env.LOCAL_TEST === '1' && process.env.USE_TUNNEL !== '1' ? `http://localhost:${PORT}` : null);

      if (!tunnelUrl) {
        const cloudflared = require('cloudflared');
        const bin = cloudflared.bin;

        // Install binary if not present
        if (!require('node:fs').existsSync(bin)) await cloudflared.install(bin);

        log('Starting cloudflared tunnel...');
        const { url, child, connections } = cloudflared.tunnel({ '--url': `http://localhost:${PORT}` });

        // A dead or stuck tunnel leaves the bot unreachable: exit so run-forever.cmd restarts everything.
        child.on('exit', code => { log(`Tunnel exited (${code}), restarting server`); process.exit(1); });
        process.on('exit', () => { try { child.kill(); } catch {} });
        tunnelUrl = await Promise.race([
          url,
          new Promise((_, rej) => setTimeout(() => rej(new Error('no tunnel URL in 60s')), 60000)),
        ]).catch(err => { log('Tunnel failed:', err.message); process.exit(1); });
        log(`Tunnel URL: ${tunnelUrl}`);

        // Quick tunnels sometimes lose their hostname while cloudflared keeps running. Check it via
        // Cloudflare DNS every minute; after 2 misses exit so run-forever.cmd brings up a new tunnel.
        const tunnelHost = new URL(tunnelUrl).hostname;
        let tunnelMisses = 0;
        setInterval(async () => {
          try {
            const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${tunnelHost}&type=A`, { headers: { accept: 'application/dns-json' } });
            const j = await r.json();
            tunnelMisses = j.Status === 0 && j.Answer?.length ? 0 : tunnelMisses + 1;
          } catch { return; } // our own internet blip, not the tunnel
          if (tunnelMisses >= 2) { log('Tunnel hostname gone, restarting server'); process.exit(1); }
        }, 60000).unref();
      } else {
        log(`Using Cloud External URL: ${tunnelUrl}`);
      }
      setTunnelUrl(tunnelUrl);

      // Publish the new server address to the fixed GitHub Pages site (never in LOCAL_TEST!)
      if (process.env.LOCAL_TEST !== '1') {
        const { publishApi } = require('./publish');
        publishApi(tunnelUrl).then(() => log('api.json published'), err => log('api.json publish failed:', err.message));
      }

      // Create bot and set tunnel URL for web app button
      bot = createBot(BOT_TOKEN);
      setBot(bot);
      require("./jobs").recoverJobs();

      // Update Telegram menu button to web app
      try {
        await bot.api.setChatMenuButton({
          menu_button: { type: 'web_app', text: 'Ochish', web_app: { url: require('./bot').appUrl() } },
        });
        log('Chat menu button updated');
      } catch (err) {
        log('Could not set chat menu button:', err.message);
      }

      const useWebhook = Boolean(tunnelUrl && tunnelUrl.startsWith('https://') && (process.env.RENDER || process.env.RENDER_EXTERNAL_URL || process.env.CLOUD_URL));
      if (useWebhook) {
        try {
          const { webhookCallback } = require('grammy');
          _webhookHandler = webhookCallback(bot, 'express');
          const hookUrl = tunnelUrl.replace(/\/$/, '') + '/telegram-webhook';
          await bot.api.setWebhook(hookUrl, { drop_pending_updates: false });
          log('Telegram webhook active:', hookUrl);
        } catch (err) {
          log('Webhook setup failed, falling back to polling:', err.message);
          _webhookHandler = null;
          bot.start({
            drop_pending_updates: true,
            onStart: () => log('Bot long polling started'),
          }).catch(e => log('Bot long polling stopped:', e.message));
        }
      } else {
        // Local dev / quick tunnel: use long polling
        try { await bot.api.deleteWebhook({ drop_pending_updates: false }); } catch {}
        bot.start({
          drop_pending_updates: true,
          onStart: () => log('Bot long polling started'),
        }).catch(err => {
          log('Bot long polling stopped:', err.message);
        });
      }

    } catch (err) {
      log('Tunnel/bot error:', err.message);
      // Still try to start bot without tunnel
      bot = createBot(BOT_TOKEN);
      if (bot) {
        setBot(bot);
        bot.start({
          drop_pending_updates: true,
          onStart: () => log('Bot started (no tunnel)'),
        }).catch(err => log('Bot polling error:', err.message));
      }
    }
  })();
}

// Graceful shutdown
process.on('SIGINT', () => {
  log('Shutting down...');
  server.close(() => process.exit(0));
});
process.on('SIGTERM', () => {
  log('Shutting down...');
  server.close(() => process.exit(0));
});
