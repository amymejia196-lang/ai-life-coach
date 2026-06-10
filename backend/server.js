import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Anthropic from "@anthropic-ai/sdk";
import Stripe from "stripe";
import "dotenv/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json());

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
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

function buildSystemPrompt(memory, systemOverride) {
  if (systemOverride) return systemOverride;

  const user = memory.user;
  const recentMoods = user.moodHistory.slice(-7);
  const moodSummary =
    recentMoods.length > 0
      ? `Recent moods: ${recentMoods.map((m) => `${m.mood} on ${m.date}`).join(", ")}`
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
- Reference their history when relevant.
- Never be preachy. Be a real coach, not a therapist.
- If you detect stress patterns, name them directly.`;
}

// ── CHAT ─────────────────────────────────────────────────
app.post("/chat", async (req, res) => {
  const { message, systemOverride } = req.body;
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
    system: buildSystemPrompt(memory, systemOverride),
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

// ── CHECKIN ───────────────────────────────────────────────
app.post("/checkin", async (req, res) => {
  const { mood, energy, note } = req.body;
  const memory = loadMemory();

  const checkIn = { mood, energy, note, date: new Date().toISOString() };
  memory.user.checkIns.push(checkIn);
  memory.user.moodHistory.push({ mood, date: new Date().toDateString() });

  if (["stressed", "anxious", "overwhelmed"].includes(mood)) {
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

// ── GOALS ─────────────────────────────────────────────────
app.post("/goals", async (req, res) => {
  const { goals } = req.body;
  const memory = loadMemory();
  memory.user.goals = goals;
  saveMemory(memory);
  res.json({ success: true, goals });
});

// ── PROFILE ───────────────────────────────────────────────
app.post("/profile", async (req, res) => {
  const { name } = req.body;
  const memory = loadMemory();
  memory.user.name = name;
  saveMemory(memory);
  res.json({ success: true });
});

// ── MEMORY ────────────────────────────────────────────────
app.get("/memory", (req, res) => {
  const memory = loadMemory();
  res.json(memory.user);
});

// ── INSIGHTS ──────────────────────────────────────────────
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
        content: `Based on my check-in history and mood patterns, give me 3 bullet-point insights and one specific recommendation.`,
      },
    ],
  });

  res.json({ insight: response.content[0].text });
});

// ── STRIPE CHECKOUT ───────────────────────────────────────
app.post("/create-checkout", async (req, res) => {
  const { userId, successUrl, cancelUrl } = req.body;

  try {
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "subscription",
      line_items: [
        {
          price: process.env.STRIPE_PRICE_ID,
          quantity: 1,
        },
      ],
      success_url: successUrl || `${req.headers.origin}?upgraded=true`,
      cancel_url: cancelUrl || req.headers.origin,
      client_reference_id: userId || "guest",
      metadata: { userId: userId || "guest" },
    });

    res.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    console.error("Stripe error:", err);
    res.status(500).json({ error: err.message });
  }
});

// ── STRIPE WEBHOOK ────────────────────────────────────────
app.post("/webhook", express.raw({ type: "application/json" }), (req, res) => {
  const sig = req.headers["stripe-signature"];
  let event;

  try {
    event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET || ""
    );
  } catch (err) {
    console.log("Webhook error:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object;
    console.log("Payment successful for:", session.client_reference_id);
    // Here you would update the user's is_pro status in Supabase
    // For now just log it
  }

  if (event.type === "customer.subscription.deleted") {
    console.log("Subscription cancelled");
  }

  res.json({ received: true });
});

// ── STRIPE STATUS CHECK ───────────────────────────────────
app.get("/subscription-status/:sessionId", async (req, res) => {
  try {
    const session = await stripe.checkout.sessions.retrieve(
      req.params.sessionId
    );
    res.json({
      status: session.payment_status,
      customerId: session.customer,
      subscriptionId: session.subscription,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Life Coach API running on port ${PORT}`));
