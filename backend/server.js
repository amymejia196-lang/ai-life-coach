import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Anthropic from "@anthropic-ai/sdk";
import "dotenv/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json());

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MEMORY_FILE = path.join(__dirname, "memory.json");

function loadMemory() {
  if (!fs.existsSync(MEMORY_FILE)) {
    const initial = {
      user: {
        name: "",
        goals: [],
        moodHistory: [],
        stressTriggers: [],
        habits: [],
        checkIns: [],
        conversationHistory: [],
        createdAt: new Date().toISOString(),
      },
    };
    fs.writeFileSync(MEMORY_FILE, JSON.stringify(initial, null, 2));
    return initial;
  }
  return JSON.parse(fs.readFileSync(MEMORY_FILE, "utf-8"));
}

function saveMemory(data) {
  fs.writeFileSync(MEMORY_FILE, JSON.stringify(data, null, 2));
}

function buildSystemPrompt(memory) {
  const user = memory.user;
  const recentMoods = user.moodHistory.slice(-7);
  const moodSummary =
    recentMoods.length > 0
      ? `Recent moods (last 7 days): ${recentMoods.map((m) => `${m.mood} on ${m.date}`).join(", ")}`
      : "No mood history yet.";

  const stressPattern =
    user.stressTriggers.length > 0
      ? `Known stress triggers: ${user.stressTriggers.join(", ")}`
      : "";

  const goalsSummary =
    user.goals.length > 0
      ? `User goals: ${user.goals.join(", ")}`
      : "Goals not set yet.";

  return `You are an AI life coach named Coach. You are warm, direct, and results-oriented.
  
User Profile:
- Name: ${user.name || "Friend"}
- ${goalsSummary}
- ${moodSummary}
- ${stressPattern}
- Check-ins completed: ${user.checkIns.length}

Rules:
- Keep responses focused and under 150 words unless they ask for something detailed.
- Always give ONE concrete next action.
- Reference their history when relevant (e.g., "You mentioned feeling stressed about X before").
- Never be preachy. Be a real coach, not a therapist.
- If you detect stress patterns, name them directly.`;
}

app.post("/chat", async (req, res) => {
  const { message, userId = "default" } = req.body;
  const memory = loadMemory();

  memory.user.conversationHistory.push({
    role: "user",
    content: message,
    timestamp: new Date().toISOString(),
  });

  const last20 = memory.user.conversationHistory.slice(-20);
  const messages = last20.map((m) => ({ role: m.role, content: m.content }));

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 400,
    system: buildSystemPrompt(memory),
    messages,
  });

  const reply = response.content[0].text;

  memory.user.conversationHistory.push({
    role: "assistant",
    content: reply,
    timestamp: new Date().toISOString(),
  });

  saveMemory(memory);
  res.json({ reply });
});

app.post("/checkin", async (req, res) => {
  const { mood, energy, note } = req.body;
  const memory = loadMemory();

  const checkIn = {
    mood,
    energy,
    note,
    date: new Date().toISOString(),
  };

  memory.user.checkIns.push(checkIn);
  memory.user.moodHistory.push({ mood, date: new Date().toDateString() });

  if (mood === "stressed" || mood === "anxious" || mood === "overwhelmed") {
    if (note && !memory.user.stressTriggers.includes(note)) {
      memory.user.stressTriggers.push(note);
    }
  }

  saveMemory(memory);

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 200,
    system: buildSystemPrompt(memory),
    messages: [
      {
        role: "user",
        content: `I just checked in. Mood: ${mood}, Energy: ${energy}/10. ${note ? `Note: ${note}` : ""}. Give me a brief, personalized response.`,
      },
    ],
  });

  res.json({ reply: response.content[0].text, checkIn });
});

app.post("/goals", async (req, res) => {
  const { goals } = req.body;
  const memory = loadMemory();
  memory.user.goals = goals;
  saveMemory(memory);
  res.json({ success: true, goals });
});

app.post("/profile", async (req, res) => {
  const { name } = req.body;
  const memory = loadMemory();
  memory.user.name = name;
  saveMemory(memory);
  res.json({ success: true });
});

app.get("/memory", (req, res) => {
  const memory = loadMemory();
  res.json(memory.user);
});

app.get("/insights", async (req, res) => {
  const memory = loadMemory();
  const user = memory.user;

  if (user.checkIns.length < 3) {
    return res.json({
      insight: "Check in at least 3 times to unlock personalized insights.",
    });
  }

  const response = await client.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 300,
    system: buildSystemPrompt(memory),
    messages: [
      {
        role: "user",
        content: `Based on my check-in history and mood patterns, give me 3 bullet-point insights about my well-being trends and one specific recommendation.`,
      },
    ],
  });

  res.json({ insight: response.content[0].text });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Life Coach API running on port ${PORT}`));
