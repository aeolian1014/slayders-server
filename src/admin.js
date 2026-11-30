'use strict';
// src/admin.js — Admin API routes (mounted at /api/admin in server.js)

const express = require('express');
const fs      = require('node:fs');
const router  = express.Router();

const db = require('./db');
const { verifyInitData } = require('./telegram-auth');

const ADMIN_ID = parseInt(process.env.ADMIN_ID || '0', 10);
const IS_DEV   = process.env.DEV === '1';
const BOT_TOKEN = process.env.BOT_TOKEN || '';

// ── Admin auth middleware ────────────────────────────────────────────────────

function adminAuth(req, res, next) {
  // 1. X-Admin-Key header
  const key = req.headers['x-admin-key'] || '';
  if (key && key === process.env.ADMIN_KEY) return next();

  // 2. DEV bypass: X-Dev-User matching ADMIN_ID
  if (IS_DEV) {
    const devUser = req.headers['x-dev-user'];
    if (devUser && parseInt(devUser, 10) === ADMIN_ID) return next();
  }

  // 3. Telegram X-Init-Data whose user.id === ADMIN_ID
  const initData = req.headers['x-init-data'] || '';
  if (initData && BOT_TOKEN) {
    const { ok, userId } = verifyInitData(initData, BOT_TOKEN);
    if (ok && userId === ADMIN_ID) return next();
  }

  return res.status(403).json({ error: "Ruxsat yo'q" });
}

router.use(adminAuth);

// ── Helper: lazy-require jobs to avoid circular deps at module load ──────────

function getJobsModule() {
  return require('./jobs');
}

// ── GET /api/admin/stats ─────────────────────────────────────────────────────

router.get('/stats', (req, res) => {
  try {
    const MSG_PRICE = (() => {
      const v = db.getSetting('MSG_PRICE');
      return v !== null ? parseInt(v, 10) : parseInt(process.env.MSG_PRICE || '100', 10);
    })();

    const chargedCount = db.countChargedMessagesToday();

    const stats = {
      users:            db.countUsers(),
      newUsersToday:    db.countNewUsersToday(),
      messagesToday:    db.countMessagesToday(),
      jobsToday:        db.countJobsToday(),
      jobsByStatus:     db.getJobsByStatus(),
      queueLength:      getJobsModule().getQueueLength(),
      revenueSpentToday: chargedCount * MSG_PRICE,
    };
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/crm — the whole CRM dashboard in one call ────────────────

router.get('/crm', (req, res) => {
  try { res.json(db.crm()); } catch (err) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/admin/users?q=&page= ───────────────────────────────────────────

router.get('/users', (req, res) => {
  try {
    const q    = req.query.q    || '';
    const page = parseInt(req.query.page || '1', 10);
    const users = db.listUsers({ q, page });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/users/:id ─────────────────────────────────────────────────

router.get('/users/:id', (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    const user   = db.getUserDetail(userId);
    if (!user) return res.status(404).json({ error: 'Topilmadi' });

    const messages = db.getUserMessages(userId, 100);
    const plans    = db.getUserPlans(userId);
    const jobs     = db.getUserJobsAdmin(userId);

    res.json({ user, messages, plans, jobs });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/users/:id/balance {delta} ────────────────────────────────

router.post('/users/:id/balance', (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    const delta  = parseInt(req.body.delta || '0', 10);
    if (!Number.isFinite(delta)) return res.status(400).json({ error: "delta raqam bo'lishi kerak" });

    db.adjustUserBalance(userId, delta);
    const user = db.getUserDetail(userId);
    res.json({ balance: user ? user.balance : 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/users/:id/reset-today ───────────────────────────────────

router.post('/users/:id/reset-today', (req, res) => {
  try {
    const userId = parseInt(req.params.id, 10);
    db.resetUserToday(userId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/jobs?status= ──────────────────────────────────────────────

router.get('/jobs', (req, res) => {
  try {
    const status = req.query.status || '';
    const rows   = db.listJobs({ status });

    // Attach plan title from plan JSON
    const jobs = rows.map(j => {
      let title = '';
      try {
        const plan = db.getPlanById(j.plan_id);
        if (plan && plan.json && plan.json.title) title = plan.json.title;
      } catch { /* ignore */ }
      return { ...j, title };
    });

    res.json(jobs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/jobs/:id/retry ───────────────────────────────────────────

router.post('/jobs/:id/retry', (req, res) => {
  try {
    const jobId = req.params.id;
    const job   = db.getJob(jobId);
    if (!job) return res.status(404).json({ error: 'Topilmadi' });

    db.requeueJob(jobId);
    getJobsModule().enqueueJob(job.user_id, job.plan_id, job.kind);

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/jobs/:id/file ─────────────────────────────────────────────

router.get('/jobs/:id/file', (req, res) => {
  try {
    const jobId = req.params.id;
    const job   = db.getJob(jobId);
    if (!job) return res.status(404).json({ error: 'Topilmadi' });
    if (job.status !== 'done' || !job.file_path) {
      return res.status(404).json({ error: 'Fayl tayyor emas' });
    }
    if (!fs.existsSync(job.file_path)) {
      return res.status(404).json({ error: 'Fayl topilmadi' });
    }
    res.download(job.file_path);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/jobs/:id/send — send the file to the admin's Telegram chat ─

router.post('/jobs/:id/send', async (req, res) => {
  const job = db.getJob(req.params.id);
  if (!job || job.status !== 'done' || !job.file_path || !fs.existsSync(job.file_path)) {
    return res.status(404).json({ error: 'Fayl topilmadi' });
  }
  const b = require('./bot').getBot();
  if (!b) return res.status(503).json({ error: 'Bot ishlamayapti' });
  try {
    const { InputFile } = require('grammy');
    await b.api.sendDocument(ADMIN_ID, new InputFile(job.file_path), { caption: `Buyurtma ${job.id}` });
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/settings ──────────────────────────────────────────────────

router.get('/settings', (req, res) => {
  try {
    const keys = ['FREE_MSG_PER_DAY', 'MSG_PRICE', 'START_BALANCE'];
    const result = {};
    for (const k of keys) {
      const v = db.getSetting(k);
      result[k] = v !== null ? parseInt(v, 10) : parseInt(process.env[k] || '0', 10);
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/admin/settings ─────────────────────────────────────────────────

router.post('/settings', (req, res) => {
  try {
    const allowed = ['FREE_MSG_PER_DAY', 'MSG_PRICE', 'START_BALANCE'];
    for (const k of allowed) {
      if (req.body[k] !== undefined) {
        const v = parseInt(req.body[k], 10);
        if (!Number.isFinite(v) || v < 0) {
          return res.status(400).json({ error: `${k} noto'g'ri qiymat` });
        }
        db.setSetting(k, v);
      }
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
