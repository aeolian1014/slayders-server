'use strict';
// src/bot.js — Slayders AI Grammy Telegram bot

const { Bot, InlineKeyboard, Keyboard, InputFile } = require('grammy');
const fs = require('node:fs');
const path = require('node:path');
const db = require('./db');
const limits = require('./limits');
const pay = require('./payments');

let _bot = null;
let _tunnelUrl = null;

function setTunnelUrl(url) {
  _tunnelUrl = url;
}

// Fixed GitHub Pages address (like real Mini Apps); ?api= carries the current tunnel, and the
// page falls back to the repo's api.json when an old button has a stale one.
const WEBAPP = 'https://aeolian1014.github.io/slayders/';
function appUrl(page = '', extra = '') {
  const api = _tunnelUrl ? 'api=' + encodeURIComponent(_tunnelUrl) : '';
  const q = [api, extra].filter(Boolean).join('&');
  return WEBAPP + page + (q ? '?' + q : '');
}

function getWebAppButton() {
  return new InlineKeyboard().webApp('Ilovani ochish', appUrl());
}

/**
 * Create and configure the Grammy bot.
 * @param {string} token
 * @returns {Bot}
 */
function createBot(token) {
  if (!token) {
    console.log('[bot] BOT_TOKEN yo\'q — bot va tunnel o\'tkazib yuborildi');
    return null;
  }

  const bot = new Bot(token);

  bot.command('start', async ctx => {
    const payload = (ctx.match || '').trim();
    if (payload) {
      const match = payload.match(/^(?:ref_)?(\d+)$/);
      if (match) {
        const referrerId = parseInt(match[1], 10);
        // Make sure the new user is saved first so foreign key / user record exists
        limits.getUser(ctx.from.id, ctx.from.first_name, ctx.from.username);
        const res = db.recordReferral(referrerId, ctx.from.id);
        if (res.success) {
          try {
            const friendName = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ') || (ctx.from.username ? '@' + ctx.from.username : 'Do\'stingiz');
            if (res.earnedCredit) {
              await bot.api.sendMessage(
                referrerId,
                `🎉 <b>Tabriklaymiz!</b> Siz <b>${res.count}</b> ta do'stingizni taklif qildingiz!\n\n` +
                `🎁 Sizga <b>1 ta universal bepul fayl yaratish</b> imkoniyati berildi! Xohlagan hujjatingizni (prezentatsiya, referat va b.) mutlaqo bepul tayyorlashingiz mumkin.`,
                { parse_mode: 'HTML' }
              );
            } else {
              const rem = 5 - (res.count % 5);
              await bot.api.sendMessage(
                referrerId,
                `👥 <b>Yangi do'stingiz qo'shildi!</b>\n\n` +
                `<b>${friendName}</b> sizning havolangiz orqali botga kirdi.\n` +
                `📊 Jami takliflar: <b>${res.count} ta</b>\n` +
                `🎯 Yana <b>${rem} ta</b> do'stingiz qo'shilsa, 1 ta bepul fayl yaratish imkoniyatiga ega bo'lasiz!`,
                { parse_mode: 'HTML' }
              );
            }
          } catch (e) {
            // Referrer might have blocked bot, ignore
          }
        }
      }
    }
    await ctx.reply('👇 Menyu', { reply_markup: menuKb(isAdmin(ctx)) });
    await sendCreateCard(ctx);
  });

  // ── Chat menu: balance, top-up, payment history, files (creating stays in the Mini App) ──
  bot.hears([BTN.create, "🚀 Yaratish"], async ctx => { // the old label still works for keyboards users already have
    awaitingAmount.delete(ctx.from.id);
    await sendCreateCard(ctx);
  });

  bot.hears(BTN.balance, async ctx => {
    awaitingAmount.delete(ctx.from.id);
    const u = limits.getUser(ctx.from.id, ctx.from.first_name, ctx.from.username);
    const freeLeft = Math.max(0, limits.getFreeLimit() - u.used_today);
    await ctx.reply(
      `💰 <b>Balansingiz:</b> ${pay.fmt(u.balance)} so'm\n` +
      `🎁 Bugungi bepul xabarlar: <b>${freeLeft}</b> ta qoldi\n` +
      `✉️ Bepul xabarlar tugagach, har bir xabar ${limits.getMsgPrice()} so'm.`,
      { parse_mode: 'HTML', reply_markup: new InlineKeyboard().text("💳 Hisobni to'ldirish", 'topup') }
    );
  });

  bot.hears(BTN.topup, ctx => showAmounts(ctx));

  async function showReferral(ctx) {
    awaitingAmount.delete(ctx.from.id);
    let botUser = '';
    try {
      const me = await bot.api.getMe();
      botUser = me.username;
    } catch {}
    const refLink = `https://t.me/${botUser || 'slayders_bot'}?start=ref_${ctx.from.id}`;
    const stats = db.getReferralStats(ctx.from.id);
    const rem = 5 - (stats.count % 5);

    const shareText = encodeURIComponent("Talabalik ishlarini (prezentatsiya, referat, mustaqil ish, esse va b.) sun'iy intellekt orqali tayyorlash uchun ajoyib bot:");
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(refLink)}&text=${shareText}`;

    const kb = new InlineKeyboard()
      .url("📤 Do'stlarga yuborish", shareUrl).row()
      .webApp("📱 Ilovada ochish", appUrl());

    await ctx.reply(
      `👥 <b>Do'stlarni taklif qiling va bepul fayl oling!</b>\n\n` +
      `Har <b>5 ta</b> taklif qilingan do'stingiz uchun sizga <b>1 ta universal bepul fayl</b> taqdim etiladi! Bu imkoniyat bilan xohlagan hujjatingizni (taqdimot, referat, mustaqil ish va b.) mutlaqo bepul tayyorlashingiz mumkin.\n\n` +
      `📊 <b>Sizning statistikangiz:</b>\n` +
      `• Taklif qilingan do'stlar: <b>${stats.count} ta</b>\n` +
      `• Mavjud bepul universal imkoniyatlar: <b>${stats.credits} ta</b>\n` +
      `• Keyingi bepul faylgacha: <b>${rem} ta</b> do'st qoldi\n\n` +
      `🔗 <b>Sizning taklif havolangiz:</b>\n` +
      `<code>${refLink}</code>\n\n` +
      `<i>Havolangizni do'stlaringizga yoki guruhlarga yuboring!</i>`,
      { parse_mode: 'HTML', reply_markup: kb }
    );
  }

  bot.hears([BTN.ref, "👥 Do'stlarni taklif qilish", "Referral", "/ref", "/referral"], showReferral);
  bot.command(['ref', 'referral'], showReferral);

  // admin only: short summary in chat + the full CRM dashboard (Mini App)
  bot.hears(BTN.stats, async ctx => {
    if (!isAdmin(ctx)) return;
    const k = db.crm().kpi, f = n => Number(n || 0).toLocaleString('ru-RU');
    const key = process.env.ADMIN_KEY || '';
    await ctx.reply(
      `📊 <b>Statistika</b>\n\n` +
      `👥 Foydalanuvchilar: <b>${f(k.users)}</b> (bugun +${k.newToday})\n` +
      `🔥 Faol 1/7/30 kun: <b>${k.active1} / ${k.active7} / ${k.active30}</b>\n` +
      `💬 Xabarlar bugun: <b>${f(k.messagesToday)}</b> (jami ${f(k.messagesTotal)})\n` +
      `📄 Buyurtmalar: <b>${f(k.jobsTotal)}</b> (bugun ${k.jobsToday}, navbatda ${k.jobsQueued}, xato ${k.jobsFailed})\n` +
      `💰 Daromad: bugun <b>${f(k.revenueToday)}</b> · 7 kun ${f(k.revenue7)} · jami <b>${f(k.revenueTotal)}</b> so'm\n` +
      `🧾 To'lagan mijozlar: ${k.payingUsers} · kutilmoqda ${k.paymentsPending} · yo'qotilgan ${k.paymentsLost}`,
      { parse_mode: 'HTML', reply_markup: new InlineKeyboard().webApp('📈 Dashboard (CRM)', appUrl('admin.html', key ? 'key=' + key : '')) }
    );
  });
  bot.callbackQuery('topup', async ctx => { await ctx.answerCallbackQuery(); await showAmounts(ctx); });

  bot.callbackQuery(/^pay:(\d+)$/, async ctx => {
    await ctx.answerCallbackQuery();
    awaitingAmount.delete(ctx.from.id);
    const base = Number(ctx.match[1]);
    if (!pay.OPTIONS.includes(base)) return;
    await showPayment(ctx, base);
  });

  bot.callbackQuery('pay:custom', async ctx => {
    await ctx.answerCallbackQuery();
    awaitingAmount.add(ctx.from.id);
    await ctx.reply(
      `✏️ Kerakli summani yozing (so'mda).\n\n` +
      `🔴 Minimal summa: <b>${pay.fmt(pay.MIN_CUSTOM)} so'm</b>\n` +
      `🔴 Summa <b>000</b> bilan tugashi kerak (masalan 6000, 15000). 6545 yoki 8700 kabi summalar qabul qilinmaydi.`,
      { parse_mode: 'HTML' }
    );
  });

  bot.callbackQuery(/^chk:(\d+)$/, async ctx => {
    const p = pay.get(Number(ctx.match[1]));
    if (!p || p.user_id !== ctx.from.id) return ctx.answerCallbackQuery();
    if (p.status === 'paid') {
      await ctx.answerCallbackQuery("To'lov tasdiqlandi!");
      await ctx.editMessageText(`✅ <b>To'lov tasdiqlandi!</b>\n\n+${pay.fmt(p.base)} so'm balansingizga qo'shildi.`, { parse_mode: 'HTML' }).catch(() => {});
    } else if (p.status === 'pending') {
      const min = Math.max(1, Math.ceil((p.expires_at - Date.now()) / 60000));
      await ctx.answerCallbackQuery({ text: `⏳ To'lov hali kelmadi. Summa yana ${min} daqiqa band. Aniq ${pay.fmt(p.amount)} so'm yuboring.`, show_alert: true });
    } else {
      await ctx.answerCallbackQuery({ text: `⌛ Bu summaning muddati tugadi. "Hisobni to'ldirish" orqali yangisini oling.`, show_alert: true });
    }
  });

  bot.callbackQuery(/^cnl:(\d+)$/, async ctx => {
    pay.cancel(Number(ctx.match[1]), ctx.from.id);
    await ctx.answerCallbackQuery('Bekor qilindi');
    await ctx.editMessageText("❌ To'lov bekor qilindi.").catch(() => {});
  });

  bot.hears(BTN.history, async ctx => {
    awaitingAmount.delete(ctx.from.id);
    const rows = pay.history(ctx.from.id);
    if (!rows.length) return ctx.reply("🧾 Hozircha to'lovlaringiz yo'q.");
    const mark = { paid: "✅ to'langan", pending: '⏳ kutilmoqda', expired: '⌛ muddati tugagan', review: '🕓 tekshirilmoqda', rejected: '❌ rad etilgan', cancelled: '❌ bekor qilingan' };
    const lines = rows.map(r => `${tashkent(r.created_at)} — <b>${pay.fmt(r.base)} so'm</b> (${pay.fmt(r.amount)}) · ${mark[r.status]}`);
    await ctx.reply("🧾 <b>To'lovlar tarixi:</b>\n\n" + lines.join('\n'), { parse_mode: 'HTML' });
  });

  bot.hears(BTN.files, async ctx => {
    awaitingAmount.delete(ctx.from.id);
    const jobs = db.getUserJobs(ctx.from.id).filter(j => j.status === 'done' && j.file_path && fs.existsSync(j.file_path));
    if (!jobs.length) return ctx.reply("📂 Hozircha tayyor fayllaringiz yo'q.");
    const kb = new InlineKeyboard();
    const topicOf = j => { try { const p = db.getPlanById(j.plan_id); return String((p && p.json && (p.json.topic || p.json.title)) || ''); } catch { return ''; } };
    const cut = s => s.length > 40 ? s.slice(0, 39).trimEnd() + '…' : s;
    jobs.slice(0, 10).forEach(j => {
      const t = topicOf(j);
      kb.text(`${j.kind}${t ? ' · ' + cut(t) : ''} · ${tashkent(j.created_at)}`, `file:${j.id}`).row();
    });
    await ctx.reply('📂 <b>Fayllarim</b> — yuborish uchun tanlang:', { parse_mode: 'HTML', reply_markup: kb });
  });

  bot.callbackQuery(/^file:(.+)$/, async ctx => {
    const job = db.getJob(ctx.match[1]);
    if (!job || job.user_id !== ctx.from.id || !job.file_path || !fs.existsSync(job.file_path)) {
      return ctx.answerCallbackQuery('Fayl topilmadi');
    }
    await ctx.answerCallbackQuery();
    const dir = path.dirname(job.file_path);
    const base = path.basename(job.file_path, path.extname(job.file_path));
    const pdfPath = path.join(dir, base + '.pdf');
    const docxPath = path.join(dir, base + '.docx');
    if (fs.existsSync(pdfPath)) {
      await ctx.replyWithDocument(new InputFile(pdfPath));
      if (fs.existsSync(docxPath)) {
        await ctx.replyWithDocument(new InputFile(docxPath));
      }
    } else {
      await ctx.replyWithDocument(new InputFile(job.file_path));
    }
  });

  // /admin command — only for ADMIN_ID
  bot.command('admin', async ctx => {
    const ADMIN_ID = parseInt(process.env.ADMIN_ID || '0', 10);
    if (!ctx.from || ctx.from.id !== ADMIN_ID) return; // silently ignore

    const ADMIN_KEY = process.env.ADMIN_KEY || '';
    const adminUrl = appUrl('admin.html', ADMIN_KEY ? 'key=' + ADMIN_KEY : '');

    const keyboard = new InlineKeyboard().webApp('Admin panel', adminUrl);
    await ctx.reply('Admin panel:', { reply_markup: keyboard });
  });

  // Receipt screenshot OR user presentation/document attachments
  bot.on(['message:photo', 'message:document'], async ctx => {
    const isDoc = !!ctx.message.document;
    const mime = ctx.message.document?.mime_type || 'image/jpeg';
    const isImage = !isDoc || mime.startsWith('image/');

    // Admin replying to a manual Premium order notification with the finished .pptx / .pdf file
    const replyTxt = ctx.message.reply_to_message?.text || ctx.message.reply_to_message?.caption || '';
    const premMatch = isDoc && require('./admins').isAdmin(ctx.from.id) && /Job:\s*#?([a-f0-9]+)/i.exec(replyTxt);
    if (premMatch) {
      const jobId = premMatch[1];
      const job = db.getJob(jobId);
      if (!job) return ctx.reply(`❌ Buyurtma topilmadi (#${jobId}).`);
      try {
        const file = await ctx.getFile();
        const fileUrl = `https://api.telegram.org/file/bot${token}/${file.file_path}`;
        const outDir = path.join(__dirname, '..', 'jobs', jobId, 'out');
        fs.mkdirSync(outDir, { recursive: true });
        const origName = ctx.message.document.file_name || `premium_${jobId}${path.extname(file.file_path) || '.pptx'}`;
        const outPath = path.join(outDir, origName.replace(/[^a-zA-Z0-9._-]/g, '_'));
        const res = await fetch(fileUrl);
        fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));
        db.updateJob(jobId, { status: 'done', file_path: outPath, finished_at: new Date().toISOString() });
        const plan = db.getPlanById(job.plan_id);
        const title = plan?.json?.title || 'Premium taqdimot';
        await require('./jobs').deliverFile(job.user_id, outPath, title, jobId, job.kind || 'prezentatsiya');
        return ctx.reply(`✅ Tayyor Premium fayl mijozga (${job.user_id}) muvaffaqiyatli yuborildi!`);
      } catch (e) {
        return ctx.reply(`❌ Yuborishda xato: ${e.message}`);
      }
    }

    const p = pay.receipt(ctx.from.id);
    if (p && isImage) {
      const uname = ctx.from.username ? '@' + ctx.from.username : 'mavjud emas';
      const esc = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
      try {
        await ctx.api.copyMessage(parseInt(process.env.ADMIN_ID, 10), ctx.chat.id, ctx.message.message_id, {
          caption: `🧾 <b>Yangi to'lov cheki:</b>\n\n👤 <b>Ism:</b> ${esc(ctx.from.first_name)}\n🔗 <b>Username:</b> ${esc(uname)}\n🆔 <b>ID:</b> <code>${ctx.from.id}</code>\n💰 <b>Summa:</b> ${pay.fmt(p.amount)} so'm (balansga +${pay.fmt(p.base)})`,
          parse_mode: 'HTML',
          reply_markup: new InlineKeyboard().text('✅ Tasdiqlash', `rok:${p.id}`).text('❌ Rad etish', `rno:${p.id}`),
        });
      } catch (e) { console.error('[bot] receipt to admin failed:', e.message); }
      return ctx.reply('Chek qabul qilindi, tez orada tekshiriladi.');
    }

    // User is sending a photo/attachment for their presentation or homework!
    try {
      const file = await ctx.getFile();
      const fileUrl = `https://api.telegram.org/file/bot${token}/${file.file_path}`;
      const ext = path.extname(file.file_path) || (isImage ? '.jpg' : '.dat');
      const uploadDir = path.join(__dirname, '..', 'data', 'uploads');
      fs.mkdirSync(uploadDir, { recursive: true });
      const origName = ctx.message.document?.file_name || `photo_${Date.now()}${ext}`;
      const savedName = `tg_${ctx.from.id}_${Date.now()}_${origName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const destPath = path.join(uploadDir, savedName);

      const res = await fetch(fileUrl);
      const buffer = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(destPath, buffer);

      const attId = db.addAttachment(ctx.from.id, origName, destPath, mime, buffer.length);
      db.addMessage(ctx.from.id, 'user', `[Foydalanuvchi rasm yubordi: ${origName}]`, [attId]);

      const keyboard = getWebAppButton();
      await ctx.reply(
        isImage
          ? `📸 <b>Rasm saqlandi!</b>\n\nUshbu rasm taqdimotingiz slaydlari yoki hujjatingizda ishlatiladi.\n\nMavzuni yozing yoki ilovani oching:`
          : `📎 <b>Fayl saqlandi!</b> (${origName})\n\nMavzuni yozing yoki ilovani oching:`,
        { parse_mode: 'HTML', reply_markup: keyboard }
      );
    } catch (err) {
      console.error('[bot] attachment save error:', err.message);
      await ctx.reply('Faylni saqlashda xatolik yuz berdi. Iltimos qaytadan yuboring.');
    }
  });

  bot.callbackQuery(/^r(ok|no):(\d+)$/, async ctx => {
    if (ctx.from.id !== parseInt(process.env.ADMIN_ID, 10)) return ctx.answerCallbackQuery();
    const id = Number(ctx.match[2]);
    const p = ctx.match[1] === 'ok' ? pay.markPaid(pay.get(id) || {}) : pay.reject(id);
    if (!p || !p.user_id) {
      await ctx.answerCallbackQuery({ text: "Allaqachon ko'rib chiqilgan.", show_alert: true });
    } else if (ctx.match[1] === 'ok') {
      await notifyPaid(p);
      await ctx.answerCallbackQuery("To'lov tasdiqlandi!");
    } else {
      await bot.api.sendMessage(p.user_id, "To'lov tasdiqlanmadi, admin bilan bog'laning.").catch(() => {});
      await ctx.answerCallbackQuery("To'lov rad etildi.");
    }
    const note = !p || !p.user_id ? '' : ctx.match[1] === 'ok' ? '\n\n✅ Tasdiqlandi' : '\n\n❌ Rad etildi';
    await ctx.editMessageCaption({ caption: (ctx.callbackQuery.message.caption || '') + note }).catch(() => {});
  });

  async function downloadTelegramDoc(ctx, doc) {
    if (!doc || !doc.file_id) return null;
    const f = await ctx.api.getFile(doc.file_id);
    const url = `https://api.telegram.org/file/bot${token}/${f.file_path}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const origName = path.basename(doc.file_name || path.basename(f.file_path) || 'file.docx');
    const dir = path.join(__dirname, '..', 'data', 'uploads', String(ctx.from.id));
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, Date.now() + '-' + origName);
    fs.writeFileSync(filePath, buf);
    const attId = db.addAttachment(ctx.from.id, origName, filePath);
    return { attId, filePath, title: origName.replace(/\.[^.]+$/, '').replace(/_/g, ' ') };
  }

  // Convert between file types: Referat/Mustaqil ish <-> Prezentatsiya (full price, built from scratch using source content)
  bot.callbackQuery(/^conv:([a-f0-9]+):([a-z_]+)$/, async ctx => {
    const jobId = ctx.match[1];
    const targetKind = ctx.match[2];
    const job = db.getJob(jobId);
    const msgDoc = ctx.callbackQuery?.message?.document;
    if ((!job || job.user_id !== ctx.from.id || job.status !== 'done') && !msgDoc) {
      return ctx.answerCallbackQuery({ text: 'Fayl topilmadi.', show_alert: true });
    }
    const { ladderFor } = require('./pricing');
    const ladder = ladderFor(targetKind, 'ordinary');
    if (!ladder) return ctx.answerCallbackQuery({ text: 'Tur topilmadi.', show_alert: true });

    const isAdmin = require('./admins').isAdmin(ctx.from.id);
    const isFreeKind = !db.hasUsedFreeForKind(ctx.from.id, targetKind);
    const LABELS = { prezentatsiya: 'Prezentatsiya', referat: 'Referat', mustaqil_ish: 'Mustaqil ish' };
    const kb = new InlineKeyboard();
    Object.entries(ladder.sizes).forEach(([sz, pr], idx) => {
      const priceLabel = isAdmin ? 'bepul' : isFreeKind ? '1-marta bepul' : `${pr.toLocaleString('ru-RU')} so‘m`;
      kb.text(`${sz} ${ladder.unit} (${priceLabel})`, `convgo:${jobId}:${targetKind}:${sz}`);
      if (idx % 2 === 1) kb.row();
    });
    await ctx.answerCallbackQuery();
    await ctx.reply(
      `🔄 <b>${LABELS[targetKind] || targetKind}</b> ga o‘tkazish uchun hajmni tanlang:\n<i>(Eslatma: ma’lumotlar 0 dan qayta ishlanadi, oddiy buyurtma narxida hisoblanadi)</i>`,
      {
        parse_mode: 'HTML',
        reply_markup: kb,
        ...(ctx.callbackQuery?.message?.message_id ? { reply_to_message_id: ctx.callbackQuery.message.message_id } : {}),
      }
    );
  });

  bot.callbackQuery(/^convgo:([a-f0-9]+):([a-z_]+):(\d+)$/, async ctx => {
    const [, jobId, targetKind, szStr] = ctx.match;
    const size = parseInt(szStr, 10);
    const srcJob = db.getJob(jobId);
    const replyDoc = ctx.callbackQuery?.message?.reply_to_message?.document;
    const validDbJob = srcJob && srcJob.user_id === ctx.from.id && srcJob.status === 'done';
    if (!validDbJob && !replyDoc) {
      return ctx.answerCallbackQuery({ text: 'Asl fayl topilmadi.', show_alert: true });
    }
    const srcPlan = validDbJob ? db.getPlanById(srcJob.plan_id) : null;
    const { priceFor, sizeText } = require('./pricing');
    const isAdmin = require('./admins').isAdmin(ctx.from.id);
    const isFreeKind = !db.hasUsedFreeForKind(ctx.from.id, targetKind);
    const refCredits = db.getReferralCredits(ctx.from.id);
    let usedRefCredit = false;
    let price = 0;
    if (!isAdmin && !isFreeKind) {
      if (refCredits > 0) { usedRefCredit = true; }
      else { price = priceFor(targetKind, 'ordinary', size); }
    }
    const user = db.getUser(ctx.from.id);
    if (!user || user.balance < price) {
      return ctx.answerCallbackQuery({
        text: `Balans yetarli emas! Kerak: ${price.toLocaleString('ru-RU')} so'm`,
        show_alert: true,
      });
    }
    if (price > 0) db.adjustUserBalance(ctx.from.id, -price);
    else if (usedRefCredit) db.useReferralCredit(ctx.from.id);

    // Attach the source file (from local disk, or fallback to Telegram file_id if server restarted)
    const attIds = [];
    let fallbackTitle = 'Fayl';
    const srcDocx = validDbJob && srcJob.file_path && srcJob.file_path.replace(/\.pdf$/i, '.docx');
    const srcToAttach = (srcDocx && fs.existsSync(srcDocx)) ? srcDocx : (validDbJob && srcJob.file_path);
    if (srcToAttach && fs.existsSync(srcToAttach)) {
      const attId = db.addAttachment(ctx.from.id, path.basename(srcToAttach), srcToAttach);
      attIds.push(attId);
    } else if (replyDoc) {
      try {
        const dl = await downloadTelegramDoc(ctx, replyDoc);
        if (dl) { attIds.push(dl.attId); fallbackTitle = dl.title; }
      } catch (e) { console.error('[bot] convgo telegram fallback failed:', e.message); }
    }

    const baseJson = srcPlan ? srcPlan.json : { title: fallbackTitle, topic: fallbackTitle };
    const newPlanJson = {
      ...baseJson,
      kind: targetKind,
      size: sizeText(targetKind, 'ordinary', size) || `${size}`,
      tier: 'ordinary',
      attachments: attIds,
    };
    const newPlanId = db.addPlan(ctx.from.id, newPlanJson);
    db.setPlanStatus(newPlanId, 'started');
    const { enqueueJob } = require('./jobs');
    const newJob = enqueueJob(ctx.from.id, newPlanId, targetKind, 'ordinary', price, usedRefCredit);

    await ctx.answerCallbackQuery('Buyurtma qabul qilindi!');
    await ctx.editMessageText(`⏳ <b>${newPlanJson.title || 'Fayl'}</b> (${newPlanJson.size}) tayyorlanmoqda...`, { parse_mode: 'HTML' }).catch(() => {});
  });

  // Edit / Expand existing finished file
  bot.callbackQuery(/^editjob:([a-f0-9]+)$/, async ctx => {
    const jobId = ctx.match[1];
    const job = db.getJob(jobId);
    const msgDoc = ctx.callbackQuery?.message?.document;
    if ((!job || job.user_id !== ctx.from.id || job.status !== 'done') && !msgDoc) {
      return ctx.answerCallbackQuery({ text: 'Fayl topilmadi.', show_alert: true });
    }
    pendingEditJob.set(ctx.from.id, { jobId, doc: msgDoc || null });
    await ctx.answerCallbackQuery();
    const isSlides = (job && job.kind === 'prezentatsiya') || (msgDoc && /\.pptx$/i.test(msgDoc.file_name || ''));
    const expandNote = isSlides ? '' : '\n• Har bir qo‘shilgan bet (kengaytirish): <b>500 so‘m</b> (masalan: «3 bet qo‘sh»)';
    await ctx.reply(
      `✏️ <b>Tahrirlash rejimi yoqildi!</b>\n\nFaqat o‘zgartirilishi kerak bo‘lgan joyni yozing (masalan: «Rejani quyidagiga almashtir: ...», «2-rasmni o‘chir», «Muallifni Aliyev Vali qil»${isSlides ? '' : ', «3 bet kengaytir»'}).\n\n<i>Narxlar:</i>\n• 1–3 ta kichik o‘zgartirish: <b>1 000 so‘m</b>\n• 3 tadan ko‘p o‘zgartirish: <b>2 000 so‘m</b>${expandNote}`,
      { parse_mode: 'HTML' }
    );
  });

  // Any non-command text -> own amount if asked for, else natural AI chat
  bot.on('message:text', async ctx => {
    if (pendingEditJob.has(ctx.from.id)) {
      const editRef = pendingEditJob.get(ctx.from.id);
      const srcJobId = typeof editRef === 'string' ? editRef : editRef.jobId;
      const srcDoc = typeof editRef === 'object' ? editRef.doc : null;
      pendingEditJob.delete(ctx.from.id);
      const srcJob = db.getJob(srcJobId);
      const validDbJob = srcJob && srcJob.user_id === ctx.from.id && srcJob.status === 'done';
      const text = String(ctx.message.text || '').trim();
      if ((validDbJob || srcDoc) && text) {
        const isSlides = (srcJob && srcJob.kind === 'prezentatsiya') || (srcDoc && /\.pptx$/i.test(srcDoc.file_name || ''));
        const expM = !isSlides && /(\d+)\s*(?:bet|sahifa|varaq)/i.exec(text);
        const expandPages = expM ? Math.min(20, Math.max(1, parseInt(expM[1], 10))) : 0;
        const editCount = expandPages > 0 && !/(?:almashtir|o['‘]zgartir|o['‘]chir|qil|tuzat|yoz)/i.test(text) ? 0 : (text.split(/[,;\n]+/).length > 3 ? 4 : 1);
        const { editPrice } = require('./pricing');
        const isAdmin = require('./admins').isAdmin(ctx.from.id);
        const price = isAdmin ? 0 : editPrice(editCount, expandPages);
        const user = db.getUser(ctx.from.id);
        if (!user || user.balance < price) {
          return ctx.reply(`Balans yetarli emas. Kerak: ${price.toLocaleString('ru-RU')} so'm, balansingizda: ${(user ? user.balance : 0).toLocaleString('ru-RU')} so'm.`);
        }
        if (price > 0) db.adjustUserBalance(ctx.from.id, -price);

        const srcDocx = validDbJob && srcJob.file_path && srcJob.file_path.replace(/\.pdf$/i, '.docx');
        const srcToAttach = (srcDocx && fs.existsSync(srcDocx)) ? srcDocx : (validDbJob && srcJob.file_path);
        const attIds = [];
        if (srcToAttach && fs.existsSync(srcToAttach)) {
          attIds.push(db.addAttachment(ctx.from.id, path.basename(srcToAttach), srcToAttach));
        } else if (srcDoc) {
          try {
            const dl = await downloadTelegramDoc(ctx, srcDoc);
            if (dl) attIds.push(dl.attId);
          } catch (e) { console.error('[bot] editjob telegram fallback failed:', e.message); }
        }
        // Include any recent images the user just sent
        const recent = db.getRecentAttachments(ctx.from.id, 10).filter(a => /\.(jpe?g|png|webp)$/i.test(a.name));
        recent.forEach(a => attIds.push(a.id));

        const planId = db.addPlan(ctx.from.id, {
          kind: 'tahrirlash',
          title: 'Tahrirlangan fayl',
          details: text,
          edit_count: editCount,
          expand_pages: expandPages,
          attachments: attIds,
        });
        db.setPlanStatus(planId, 'started');
        const { enqueueJob } = require('./jobs');
        enqueueJob(ctx.from.id, planId, 'tahrirlash', 'ordinary', price, false);
        return ctx.reply(`✏️ Tahrirlash boshlandi! (${isAdmin ? 'bepul' : price.toLocaleString('ru-RU') + " so'm"}). Tayyor bo‘lishi bilan yuboraman.`);
      }
    }

    if (awaitingAmount.has(ctx.from.id)) {
      const err = pay.customError(ctx.message.text);
      if (err) return ctx.reply(err, { parse_mode: 'HTML' });
      awaitingAmount.delete(ctx.from.id);
      return showPayment(ctx, Number(ctx.message.text.replace(/[\s,.']/g, '')));
    }

    const text = String(ctx.message.text || '').trim();
    if (!text) return;

    // Show typing status in Telegram
    ctx.replyWithChatAction('typing').catch(() => {});

    try {
      const { chat } = require('./chat');
      const since = new Date(Date.now() - 15 * 60000).toISOString();
      const attIds = db.getAttachmentIdsSince(ctx.from.id, since);
      const atts = db.getAttachments(ctx.from.id, attIds);

      const { reply, plan } = await chat(ctx.from.id, text, atts);

      if (plan) {
        const planSince = [new Date(Date.now() - 10 * 60000).toISOString(), db.getLastPlanTime(ctx.from.id) || ''].sort().pop();
        plan.attachments = [...new Set(db.getAttachmentIdsSince(ctx.from.id, planSince))];
        const planId = db.addPlan(ctx.from.id, plan);

        const kb = new InlineKeyboard();
        if (plan.kind === 'prezentatsiya') {
          kb.webApp('⚡ 10 slayd', appUrl('index.html', `plan=${planId}&size=10&tier=ordinary`))
            .webApp('⚡ 15 slayd', appUrl('index.html', `plan=${planId}&size=15&tier=ordinary`))
            .row()
            .webApp('⚡ 20 slayd', appUrl('index.html', `plan=${planId}&size=20&tier=ordinary`))
            .row()
            .webApp('💎 12 slayd Premium', appUrl('index.html', `plan=${planId}&size=12&tier=premium`))
            .webApp('💎 16 slayd Premium', appUrl('index.html', `plan=${planId}&size=16&tier=premium`))
            .row();
        } else if (plan.kind === 'referat' || plan.kind === 'mustaqil_ish') {
          kb.webApp('📄 15 bet', appUrl('index.html', `plan=${planId}&size=15`))
            .webApp('📄 20 bet', appUrl('index.html', `plan=${planId}&size=20`))
            .row()
            .webApp('📄 25 bet', appUrl('index.html', `plan=${planId}&size=25`))
            .webApp('📄 30 bet', appUrl('index.html', `plan=${planId}&size=30`))
            .row();
        }
        kb.webApp('🚀 Ilovada to\'liq ko\'rish va boshlash', appUrl('index.html', 'plan=' + planId));
        await ctx.reply(reply, { reply_markup: kb });
      } else {
        const kb = getWebAppButton();
        await ctx.reply(reply, { reply_markup: kb });
      }
    } catch (err) {
      console.error('[bot] chat error:', err.message);
      const kb = getWebAppButton();
      await ctx.reply(
        'Xabaringiz qabul qilindi. Quyidagi tugma orqali ilovani ochib taqdimotni tezda yaratishingiz mumkin:',
        kb ? { reply_markup: kb } : {}
      );
    }
  });

  bot.command(['cancel', 'stop'], async ctx => {
    const activeJobs = db.getUserJobs(ctx.from.id).filter(j => j.status === 'queued' || j.status === 'running');
    if (!activeJobs.length) {
      return ctx.reply("Hozirda faol yoki tayyorlanayotgan buyurtmangiz yo'q.");
    }
    const { cancelJob } = require('./jobs');
    let totalBack = 0;
    for (const j of activeJobs) {
      const res = await cancelJob(j.id, ctx.from.id);
      if (res.ok) totalBack += (res.refunded || 0);
    }
    await ctx.reply(
      `🛑 <b>Buyurtma to‘xtatildi!</b>\n\n` +
      (totalBack > 0 ? `💰 <b>${totalBack.toLocaleString('ru-RU')} so‘m</b> balansingizga qaytarildi.` : `Balansingiz va imkoniyatingiz to‘liq saqlab qolindi.`),
      { parse_mode: 'HTML' }
    );
  });

  bot.catch(err => {
    console.error('[bot] Error:', err.message);
  });

  _bot = bot;
  return bot;
}

const BTN = {
  create: '🚀 Yasash', balance: '💰 Balans', topup: "💳 Hisobni to'ldirish",
  ref: "👥 Do'stlarni taklif qilish",
  history: "🧾 To'lovlar tarixi", files: '📂 Fayllarim', stats: '📊 Statistika', // stats: admin only
};
const isAdmin = ctx => !!ctx.from && ctx.from.id === parseInt(process.env.ADMIN_ID || '0', 10);
const awaitingAmount = new Set(); // users who tapped "Boshqa summa" and now type an amount
const pendingEditJob = new Map(); // userId -> jobId waiting for edit/expand instructions in Telegram chat

function menuKb(admin = false) {
  const kb = new Keyboard()
    .text(BTN.create).text(BTN.balance).row()
    .text(BTN.topup).text(BTN.ref).row()
    .text(BTN.files).text(BTN.history);
  return (admin ? kb.row().text(BTN.stats) : kb).resized();
}

const tashkent = iso => new Date(iso).toLocaleString('uz', { timeZone: 'Asia/Tashkent', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// Banner + Mini App button; falls back to plain text if the picture can't be sent
async function sendCreateCard(ctx) {
  const caption = '✨ <b>Yangi fayl yaratish</b>\n\nPrezentatsiya, referat, mustaqil ish, test, krossvord yoki esse — ilovani oching va buyurtma bering.';
  try {
    await ctx.replyWithPhoto(new InputFile(path.join(__dirname, '..', 'assets', 'create.png')), {
      caption, parse_mode: 'HTML', reply_markup: getWebAppButton(),
    });
  } catch (e) {
    await ctx.reply('Yangi fayl yaratish uchun ilovani oching:', { reply_markup: getWebAppButton() });
  }
}

async function showAmounts(ctx) {
  awaitingAmount.delete(ctx.from.id);
  const kb = new InlineKeyboard();
  pay.OPTIONS.forEach((a, i) => { kb.text(`${pay.fmt(a)} so'm`, `pay:${a}`); if (i % 2) kb.row(); });
  kb.text('✏️ Boshqa summa', 'pay:custom');
  await ctx.reply(
    "💳 <b>Hisobni to'ldirish</b>\n\nKerakli summani tanlang yoki o'zingiz yozing " +
    `(kamida ${pay.fmt(pay.MIN_CUSTOM)} so'm, summa 000 bilan tugashi kerak):`,
    { parse_mode: 'HTML', reply_markup: kb }
  );
}

async function showPayment(ctx, base) {
  const p = await pay.reserve(ctx.from.id, base);
  if (!p) return ctx.reply("⏳ Hozir barcha to'lov summalari band. Iltimos, bir necha daqiqadan keyin qayta urinib ko'ring.");
  const min = Math.max(1, Math.round((p.expires_at - Date.now()) / 60000));
  const owner = (process.env.CARD_OWNER || '').replace(/</g, '&lt;');
  await ctx.reply(
    `💳 <b>To'lov ma'lumotlari:</b>\n\n` +
    `💰 <b>Aniq summa:</b> <code>${p.amount}</code> (${pay.fmt(p.amount)} so'm)\n` +
    `💳 <b>Karta raqami:</b> <code>${process.env.CARD_NUMBER}</code>\n` +
    `👤 <b>Karta egasi:</b> ${owner}\n` +
    `⏱ Bu summa siz uchun <b>${min} daqiqa</b> band qilingan.\n` +
    `🔴 <b>DIQQAT!</b> Aniq <b>${pay.fmt(p.amount)} so'm</b> yuborsangiz, bot to'lovni darhol avtomatik tasdiqlaydi.\n` +
    `🔴 Agar aniq summani yubormasangiz yoki ${pay.RESERVE_MIN} daqiqadan keyin yuborsangiz, to'lov avtomatik tasdiqlanmaydi. Bunday holda to'lov chekining rasmini (skrinshot) shu yerga yuboring, admin qo'lda tasdiqlaydi.`,
    {
      parse_mode: 'HTML',
      reply_markup: new InlineKeyboard()
        .copyText('📋 Karta raqamini nusxalash', (process.env.CARD_NUMBER || '').replace(/\s/g, '')).row()
        .copyText('📋 Summani nusxalash', String(p.amount)).row()
        .text("✅ To'lovni tekshirish", `chk:${p.id}`).text('❌ Bekor qilish', `cnl:${p.id}`),
    }
  );
}

/** Called when a bank SMS matched a reservation: tell the user and the admin. */
async function notifyPaid(p) {
  if (!_bot) return;
  const u = db.getUser(p.user_id);
  await _bot.api.sendMessage(
    p.user_id,
    `🎉 <b>To'lov tasdiqlandi!</b>\n\n+${pay.fmt(p.base)} so'm qo'shildi.\n💰 Balansingiz: <b>${pay.fmt(u ? u.balance : p.base)} so'm</b>`,
    { parse_mode: 'HTML' }
  ).catch(() => {});
  const admin = parseInt(process.env.ADMIN_ID || '0', 10);
  if (admin) await _bot.api.sendMessage(admin, `✅ Avto-tasdiqlandi: ${p.user_id}, summa ${p.amount} (+${p.base})`).catch(() => {});
}

function getBot() {
  return _bot;
}

module.exports = { notifyPaid, createBot, setTunnelUrl, getBot, appUrl };
