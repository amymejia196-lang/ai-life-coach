import { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  SafeAreaView,
} from "react-native";

const API_URL = "http://localhost:3000"; // Change to your server IP

const MOODS = [
  { label: "Great", emoji: "🔥", value: "great" },
  { label: "Good", emoji: "✨", value: "good" },
  { label: "Meh", emoji: "😐", value: "meh" },
  { label: "Tired", emoji: "😴", value: "tired" },
  { label: "Stressed", emoji: "😤", value: "stressed" },
  { label: "Low", emoji: "💙", value: "low" },
];

export default function App() {
  const [screen, setScreen] = useState("chat"); // chat | checkin | insights
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hey — I'm Coach. What's on your mind, or what do you want to work on today?",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedMood, setSelectedMood] = useState(null);
  const [energy, setEnergy] = useState(5);
  const [moodNote, setMoodNote] = useState("");
  const [insights, setInsights] = useState("");
  const scrollRef = useRef();

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;
    const userMsg = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: userMsg }]);
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userMsg }),
      });
      const data = await res.json();
      setMessages((prev) => [...prev, { role: "assistant", text: data.reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Connection error — make sure the backend is running." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const submitCheckIn = async () => {
    if (!selectedMood) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mood: selectedMood, energy, note: moodNote }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        { role: "user", text: `Check-in: ${selectedMood}, energy ${energy}/10${moodNote ? `, ${moodNote}` : ""}` },
        { role: "assistant", text: data.reply },
      ]);
      setSelectedMood(null);
      setMoodNote("");
      setEnergy(5);
      setScreen("chat");
    } catch {
      alert("Error submitting check-in.");
    } finally {
      setLoading(false);
    }
  };

  const loadInsights = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/insights`);
      const data = await res.json();
      setInsights(data.insight);
    } catch {
      setInsights("Could not load insights.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (screen === "insights") loadInsights();
  }, [screen]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Coach</Text>
        <View style={styles.tabs}>
          {["chat", "checkin", "insights"].map((s) => (
            <TouchableOpacity key={s} onPress={() => setScreen(s)} style={[styles.tab, screen === s && styles.tabActive]}>
              <Text style={[styles.tabText, screen === s && styles.tabTextActive]}>
                {s === "chat" ? "Chat" : s === "checkin" ? "Check In" : "Insights"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {screen === "chat" && (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={90}>
          <ScrollView ref={scrollRef} style={styles.messages} contentContainerStyle={{ padding: 16 }}>
            {messages.map((m, i) => (
              <View key={i} style={[styles.bubble, m.role === "user" ? styles.userBubble : styles.botBubble]}>
                <Text style={[styles.bubbleText, m.role === "user" && styles.userBubbleText]}>{m.text}</Text>
              </View>
            ))}
            {loading && (
              <View style={styles.botBubble}>
                <ActivityIndicator size="small" color="#6C63FF" />
              </View>
            )}
          </ScrollView>
          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder="Talk to your coach..."
              placeholderTextColor="#aaa"
              multiline
              onSubmitEditing={sendMessage}
            />
            <TouchableOpacity style={styles.sendBtn} onPress={sendMessage}>
              <Text style={styles.sendBtnText}>↑</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      )}

      {screen === "checkin" && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
          <Text style={styles.sectionTitle}>How are you feeling?</Text>
          <View style={styles.moodGrid}>
            {MOODS.map((m) => (
              <TouchableOpacity
                key={m.value}
                style={[styles.moodBtn, selectedMood === m.value && styles.moodBtnActive]}
                onPress={() => setSelectedMood(m.value)}
              >
                <Text style={styles.moodEmoji}>{m.emoji}</Text>
                <Text style={[styles.moodLabel, selectedMood === m.value && styles.moodLabelActive]}>{m.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.sectionTitle}>Energy level: {energy}/10</Text>
          <View style={styles.energyRow}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <TouchableOpacity key={n} style={[styles.energyDot, n <= energy && styles.energyDotActive]} onPress={() => setEnergy(n)} />
            ))}
          </View>

          <Text style={styles.sectionTitle}>What's on your mind? (optional)</Text>
          <TextInput
            style={styles.noteInput}
            value={moodNote}
            onChangeText={setMoodNote}
            placeholder="Work deadline, sleep, workout..."
            placeholderTextColor="#aaa"
            multiline
          />

          <TouchableOpacity
            style={[styles.submitBtn, !selectedMood && styles.submitBtnDisabled]}
            onPress={submitCheckIn}
            disabled={!selectedMood || loading}
          >
            {loading ? <ActivityIndicator color="white" /> : <Text style={styles.submitBtnText}>Submit Check-In</Text>}
          </TouchableOpacity>
        </ScrollView>
      )}

      {screen === "insights" && (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
          <Text style={styles.sectionTitle}>Your patterns</Text>
          {loading ? (
            <ActivityIndicator size="large" color="#6C63FF" style={{ marginTop: 40 }} />
          ) : (
            <View style={styles.insightCard}>
              <Text style={styles.insightText}>{insights || "No insights yet."}</Text>
            </View>
          )}
          <TouchableOpacity style={styles.refreshBtn} onPress={loadInsights}>
            <Text style={styles.refreshBtnText}>Refresh insights</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0f0f13" },
  header: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 0 },
  headerTitle: { fontSize: 28, fontWeight: "700", color: "#fff", marginBottom: 12 },
  tabs: { flexDirection: "row", gap: 8, marginBottom: 8 },
  tab: { paddingVertical: 6, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: "#333" },
  tabActive: { backgroundColor: "#6C63FF", borderColor: "#6C63FF" },
  tabText: { color: "#888", fontSize: 13 },
  tabTextActive: { color: "#fff", fontWeight: "600" },
  messages: { flex: 1, backgroundColor: "#0f0f13" },
  bubble: { marginBottom: 12, maxWidth: "80%", borderRadius: 16, padding: 12 },
  botBubble: { backgroundColor: "#1a1a24", alignSelf: "flex-start" },
  userBubble: { backgroundColor: "#6C63FF", alignSelf: "flex-end" },
  bubbleText: { color: "#e8e8f0", fontSize: 15, lineHeight: 22 },
  userBubbleText: { color: "#fff" },
  inputRow: { flexDirection: "row", padding: 12, gap: 8, borderTopWidth: 1, borderTopColor: "#1e1e2e", backgroundColor: "#0f0f13" },
  input: { flex: 1, backgroundColor: "#1a1a24", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, color: "#fff", fontSize: 15, maxHeight: 100 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: "#6C63FF", alignItems: "center", justifyContent: "center" },
  sendBtnText: { color: "#fff", fontSize: 20, fontWeight: "700" },
  sectionTitle: { color: "#fff", fontSize: 16, fontWeight: "600", marginBottom: 12, marginTop: 8 },
  moodGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 24 },
  moodBtn: { width: "30%", alignItems: "center", padding: 14, borderRadius: 14, backgroundColor: "#1a1a24", borderWidth: 1, borderColor: "#2a2a3a" },
  moodBtnActive: { borderColor: "#6C63FF", backgroundColor: "#1e1a3a" },
  moodEmoji: { fontSize: 24, marginBottom: 4 },
  moodLabel: { color: "#888", fontSize: 12 },
  moodLabelActive: { color: "#a09cf0" },
  energyRow: { flexDirection: "row", gap: 8, marginBottom: 24 },
  energyDot: { width: 24, height: 24, borderRadius: 12, backgroundColor: "#1a1a24", borderWidth: 1, borderColor: "#333" },
  energyDotActive: { backgroundColor: "#6C63FF", borderColor: "#6C63FF" },
  noteInput: { backgroundColor: "#1a1a24", borderRadius: 14, padding: 14, color: "#fff", fontSize: 15, minHeight: 80, textAlignVertical: "top", marginBottom: 24 },
  submitBtn: { backgroundColor: "#6C63FF", borderRadius: 14, padding: 16, alignItems: "center" },
  submitBtnDisabled: { backgroundColor: "#2a2a3a" },
  submitBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  insightCard: { backgroundColor: "#1a1a24", borderRadius: 16, padding: 18, marginBottom: 16 },
  insightText: { color: "#c8c8e0", fontSize: 15, lineHeight: 24 },
  refreshBtn: { borderWidth: 1, borderColor: "#6C63FF", borderRadius: 14, padding: 14, alignItems: "center" },
  refreshBtnText: { color: "#6C63FF", fontWeight: "600" },
});
