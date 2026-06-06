import TelegramBot from "node-telegram-bot-api";
import Anthropic from "@anthropic-ai/sdk";
import fs from "fs";
import "dotenv/config";

const bot = new TelegramBot(process.env.TELEGRAM_TOKEN, { polling: true });
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const MEMORY_FILE = "./telegram-memory.json";

function loadUserMemory(chatId) {
  let data = {};
  if (fs.existsSync(MEMORY_FILE)) {
    data = JSON.parse(fs.readFileSync(MEMORY_FILE, "utf-8"));
  }
  if (!data[chatId]) {
    data[chatId] = {
      history: [],
      goals: [],
      moodHistory: [],
      stressTriggers: [],
      name: "",
    };
  }
  return { data, user: data[chatId] };
}

function saveUserMemory(chatId, data) {
  fs.writeFileSync(MEMORY_FILE, JSON.stringify(data, null, 2));
}

function buildPrompt(user) {
  const recentMoods = user.moodHistory.slice(-5).map((m) => m.mood).join(", ");
  return `You are Coach, a direct AI life coach on Telegram.
User: ${user.name || "Friend"}
Goals: ${user.goals.join(", ") || "not set"}
Recent moods: ${recentMoods || "unknown"}
Stress triggers: ${user.stressTriggers.join(", ") || "none logged"}

Keep replies SHORT (under 100 words). Always give 1 next action. Be real, not fluffy.`;
}

const commands = {
  "/start": async (chatId, firstName) => {
    const { data, user } = loadUserMemory(chatId);
    user.name = firstName;
    saveUserMemory(chatId, data);
    return `Hey ${firstName}! I'm Coach — your AI life coach.\n\nCommands:\n/checkin — log your mood\n/goals — set your goals\n/insights — get patterns\n/morning — morning brief\n\nOr just talk to me.`;
  },

  "/checkin": async (chatId) => {
    return `How are you feeling right now?\n\nReply with: mood, energy 1-10, and (optional) what's on your mind.\n\nExample: "stressed, 4, work deadline"`;
  },

  "/goals": async (chatId) => {
    return `What are your top 3 goals right now?\n\nJust list them, one per line. I'll remember them and coach you around them.`;
  },

  "/insights": async (chatId) => {
    const { data, user } = loadUserMemory(chatId);
    if (user.moodHistory.length < 3) {
      return "Check in at least 3 times first — I need data to spot patterns.";
    }

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 250,
      system: buildPrompt(user),
      messages: [
        {
          role: "user",
          content: `My mood history: ${JSON.stringify(user.moodHistory.slice(-10))}. Give me 2-3 bullet insights and one action.`,
        },
      ],
    });
    return response.content[0].text;
  },

  "/morning": async (chatId) => {
    const { data, user } = loadUserMemory(chatId);
    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 200,
      system: buildPrompt(user),
      messages: [
        {
          role: "user",
          content: "Give me my morning brief: 1 reset thought, 1 focus for today, 1 action. Keep it punchy.",
        },
      ],
    });
    return response.content[0].text;
  },
};

bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text || "";
  const firstName = msg.from?.first_name || "Friend";

  try {
    if (commands[text]) {
      const reply = await commands[text](chatId, firstName);
      bot.sendMessage(chatId, reply);
      return;
    }

    const { data, user } = loadUserMemory(chatId);

    if (user.awaitingGoals) {
      user.goals = text.split("\n").filter(Boolean);
      user.awaitingGoals = false;
      saveUserMemory(chatId, data);
      bot.sendMessage(chatId, `Goals locked in:\n${user.goals.map((g) => `• ${g}`).join("\n")}\n\nI'll coach you around these.`);
      return;
    }

    const checkinPattern = /^(.+),\s*(\d+)(?:,\s*(.+))?$/;
    const checkinMatch = text.match(checkinPattern);
    if (checkinMatch) {
      const [, mood, energy, note] = checkinMatch;
      user.moodHistory.push({ mood: mood.trim(), energy: parseInt(energy), note, date: new Date().toDateString() });
      if (["stressed", "anxious", "overwhelmed"].includes(mood.trim().toLowerCase()) && note) {
        if (!user.stressTriggers.includes(note.trim())) {
          user.stressTriggers.push(note.trim());
        }
      }
      saveUserMemory(chatId, data);
    }

    user.history.push({ role: "user", content: text });
    const last10 = user.history.slice(-10);

    const response = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 300,
      system: buildPrompt(user),
      messages: last10.map((m) => ({ role: m.role, content: m.content })),
    });

    const reply = response.content[0].text;
    user.history.push({ role: "assistant", content: reply });
    saveUserMemory(chatId, data);
    bot.sendMessage(chatId, reply);

  } catch (err) {
    console.error(err);
    bot.sendMessage(chatId, "Something went wrong. Try again.");
  }
});

console.log("Telegram life coach bot running...");
