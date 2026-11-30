# talaba-bot

**Talaba-bot** — talabalar uchun akademik fayllar (prezentatsiya, referat, mustaqil ish va boshqalar) yaratuvchi Telegram boti.

**Talaba-bot** is a Telegram bot for Uzbek students that generates academic files (presentations, essays, independent works, tests, etc.) using AI.

---

## O'rnatish / Setup

```bash
npm install
copy .env.example .env
# .env faylini tahrirlang / Edit .env file
```

## Ishga tushirish / Run

```bash
node src/server.js
# yoki / or
start.bat
```

## Muhit o'zgaruvchilari / Environment Variables

| Variable | Default | Description |
|---|---|---|
| `BOT_TOKEN` | — | Telegram bot token (@BotFather) |
| `PORT` | `8787` | HTTP server port |
| `FREE_MSG_PER_DAY` | `100` | Free messages per user per day |
| `MSG_PRICE` | `100` | Message price in so'm after free limit |
| `START_BALANCE` | `0` | Starting balance for new users |
| `DEV` | `0` | Dev mode: `1` enables X-Dev-User bypass |

## Talablar / Requirements

- Node.js 24+
- Windows (cloudflared tunnel)
