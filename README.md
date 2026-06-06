# AI Life Coach Ecosystem

A full AI life coaching system with 4 connected components, all powered by Claude (Anthropic).

```
ai-life-coach/
├── backend/          ← REST API + Memory Engine
├── telegram-bot/     ← Telegram coach bot
├── automation/       ← Scheduled daily coaching
└── mobile-app/       ← React Native app
```

---

## Quick Start

### Prerequisites
- Node.js 18+
- An Anthropic API key → https://console.anthropic.com
- (Optional) Telegram bot token → https://t.me/BotFather
- (Optional) Expo CLI for mobile → `npm install -g expo-cli`

---

## 1. Backend (Start Here)

The backend is the brain — all other systems connect to it.

```bash
cd backend
cp .env.example .env
# Add your ANTHROPIC_API_KEY to .env
npm install
npm run dev
```

Running on: `http://localhost:3000`

### API Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/chat` | Send a message, get a coached reply |
| POST | `/checkin` | Log mood + energy |
| POST | `/goals` | Set user goals |
| POST | `/profile` | Set user name |
| GET | `/memory` | View full user memory |
| GET | `/insights` | Get AI-generated pattern insights |

### Chat example
```bash
curl -X POST http://localhost:3000/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "I feel overwhelmed and don'\''t know where to start"}'
```

### Check-in example
```bash
curl -X POST http://localhost:3000/checkin \
  -H "Content-Type: application/json" \
  -d '{"mood": "stressed", "energy": 4, "note": "work deadline"}'
```

---

## 2. Telegram Bot

```bash
cd telegram-bot
cp .env.example .env
# Add ANTHROPIC_API_KEY and TELEGRAM_TOKEN to .env
npm install
npm start
```

### Get a Telegram token
1. Open Telegram → search `@BotFather`
2. Send `/newbot` and follow the prompts
3. Copy the token into your `.env`

### Bot commands
- `/start` — introduce yourself
- `/checkin` — log your mood
- `/goals` — set your goals
- `/insights` — see patterns
- `/morning` — get a morning brief

---

## 3. Automation (Daily Coaching)

Sends automated coaching at scheduled times. Connects to the same memory file as the backend.

```bash
cd automation
npm install
node scheduler.js
```

### Schedule
| Time | What it does |
|------|-------------|
| 8:00 AM daily | Morning brief (motivation + focus + action) |
| 12:30 PM weekdays | Habit nudge |
| 8:00 PM daily | Evening reflection |
| 7:00 PM Sundays | Weekly review |

### Connect to Telegram or SMS
Uncomment the delivery sections in `scheduler.js` and add:
```
TELEGRAM_TOKEN=...
TELEGRAM_CHAT_ID=...  # Your personal chat ID
# Or for SMS:
TWILIO_SID=...
TWILIO_AUTH=...
TWILIO_PHONE=...
USER_PHONE=...
```

---

## 4. Mobile App (React Native)

```bash
cd mobile-app
npx create-expo-app . --template blank
# Copy App.jsx into the project root
npm install
npx expo start
```

Update `API_URL` in `App.jsx` to your backend IP (use your local network IP, not localhost, for physical devices).

### Features
- Chat screen with full conversation history
- Mood + energy check-in with 6 mood options
- Insights screen showing AI-detected patterns

---

## Memory System

All data is stored in `backend/memory.json`:

```json
{
  "user": {
    "name": "Alex",
    "goals": ["build routine", "reduce stress", "exercise 3x/week"],
    "moodHistory": [
      { "mood": "stressed", "energy": 4, "date": "Mon May 25 2026" }
    ],
    "stressTriggers": ["work deadline", "poor sleep"],
    "habits": [],
    "checkIns": [...],
    "conversationHistory": [...]
  }
}
```

After enough check-ins, the coach will say things like:
> "You've been stressed 3 days in a row — what's the actual source?"
> "Your energy drops on Thursdays. Let's look at Wednesday nights."

---

## Stack

- **AI**: Anthropic Claude (`claude-sonnet-4-20250514`)
- **Backend**: Node.js + Express
- **Bot**: node-telegram-bot-api
- **Scheduler**: node-cron
- **Mobile**: React Native + Expo
- **Memory**: JSON file (swap for SQLite/Postgres for production)

---

## Upgrading to Production

- Replace `memory.json` with SQLite (`better-sqlite3`) or Postgres (`pg`)
- Add user authentication (JWT)
- Deploy backend to Railway, Render, or Fly.io
- Use Twilio for SMS delivery
- Submit mobile app to App Store / Google Play via Expo EAS Build
