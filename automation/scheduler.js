import cron from "node-cron";
import Anthropic from "@anthropic-ai/sdk";
import fs from "fs";
import "dotenv/config";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MEMORY_FILE = "../backend/memory.json";
const LOG_FILE = "./automation-log.json";

function loadMemory() {
  if (!fs.existsSync(MEMORY_FILE)) return null;
  return JSON.parse(fs.readFileSync(MEMORY_FILE, "utf-8"));
}

function logEntry(type, content) {
  let log = [];
  if (fs.existsSync(LOG_FILE)) {
    log = JSON.parse(fs.readFileSync(LOG_FILE, "utf-8"));
  }
  log.push({ type, content, timestamp: new Date().toISOString() });
  fs.writeFileSync(LOG_FILE, JSON.stringify(log.slice(-100), null, 2));
  console.log(`[${type.toUpperCase()}] ${new Date().toLocaleTimeString()}\n${content}\n`);
}

async function generateCoaching(promptType, extraContext = "") {
  const memory = loadMemory();
  const user = memory?.user;

  const userContext = user
    ? `User: ${user.name || "Friend"} | Goals: ${user.goals.join(", ") || "none"} | Recent moods: ${user.moodHistory.slice(-3).map((m) => m.mood).join(", ") || "unknown"}`
    : "New user, no history yet.";

  const prompts = {
    morning: `You are a morning life coach. ${userContext}
Give:
• One grounding thought (1 sentence)
• Today's focus (1 sentence)  
• One concrete action to do before noon
Keep it punchy. No fluff.`,

    evening: `You are an evening reflection coach. ${userContext}
Give:
• One question to reflect on tonight
• One thing to acknowledge (something good, even small)
• One thing to set up for tomorrow
Keep it calm and brief.`,

    weekly: `You are a weekly review coach. ${userContext}
Give:
• A summary of what this week's mood/energy data suggests
• One pattern to break next week
• One thing to double down on
• Three focus areas for next week
Be direct and specific.`,

    habit_check: `You are a habit accountability coach. ${userContext}
Send a short, direct habit nudge. Pick ONE habit from their goals and give a 2-sentence reminder of why it matters + the smallest possible action right now.`,
  };

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 300,
    messages: [{ role: "user", content: prompts[promptType] + extraContext }],
  });

  return response.content[0].text;
}

// Morning brief — every day at 8:00 AM
cron.schedule("0 8 * * *", async () => {
  const content = await generateCoaching("morning");
  logEntry("morning", content);
  // TODO: send via Telegram, SMS (Twilio), or push notification
  // await sendTelegram(content);
  // await sendSMS(content);
});

// Evening reflection — every day at 8:00 PM
cron.schedule("0 20 * * *", async () => {
  const content = await generateCoaching("evening");
  logEntry("evening", content);
});

// Midday habit nudge — weekdays at 12:30 PM
cron.schedule("30 12 * * 1-5", async () => {
  const content = await generateCoaching("habit_check");
  logEntry("habit_check", content);
});

// Weekly review — every Sunday at 7:00 PM
cron.schedule("0 19 * * 0", async () => {
  const content = await generateCoaching("weekly");
  logEntry("weekly_review", content);
});

// Optional: Twilio SMS integration (uncomment + install twilio)
// import twilio from "twilio";
// const twilioClient = twilio(process.env.TWILIO_SID, process.env.TWILIO_AUTH);
// async function sendSMS(message) {
//   await twilioClient.messages.create({
//     body: message,
//     from: process.env.TWILIO_PHONE,
//     to: process.env.USER_PHONE,
//   });
// }

// Optional: Telegram delivery
// import TelegramBot from "node-telegram-bot-api";
// const tgBot = new TelegramBot(process.env.TELEGRAM_TOKEN);
// async function sendTelegram(message) {
//   await tgBot.sendMessage(process.env.TELEGRAM_CHAT_ID, message);
// }

console.log("Automation scheduler running...");
console.log("  • 8:00 AM  — Morning brief (daily)");
console.log("  • 12:30 PM — Habit nudge (weekdays)");
console.log("  • 8:00 PM  — Evening reflection (daily)");
console.log("  • 7:00 PM  — Weekly review (Sundays)");
