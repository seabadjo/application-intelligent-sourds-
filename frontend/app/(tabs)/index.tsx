import * as Haptics from "expo-haptics";
import {
  ArrowDownUp,
  Copy,
  Mic,
  MicOff,
  Play,
  Square,
  Volume2,
} from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { SafeAreaView } from "react-native-safe-area-context";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";

import { api } from "@/src/api";
import { useAuth } from "@/src/contexts/AuthContext";
import { useAudioPlayback } from "@/src/hooks/useAudioPlayback";
import { useAudioRecording } from "@/src/hooks/useAudioRecording";
import { colors, radii, shadows, typography } from "@/src/theme";

type Mode = "stt" | "tts" | "conversation";

const MODE_TABS: { id: Mode; label: string }[] = [
  { id: "stt", label: "Voix → Texte" },
  { id: "tts", label: "Texte → Voix" },
  { id: "conversation", label: "Conversation" },
];

type ConversationTurn = {
  id: string;
  speaker: "entendant" | "sourd";
  text: string;
  ts: number;
};

export default function Communiquer() {
  const { user } = useAuth();
  const [mode, setMode] = useState<Mode>("stt");
  const [transcript, setTranscript] = useState<string>("");
  const [ttsText, setTtsText] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);
  const [conv, setConv] = useState<ConversationTurn[]>([]);
  const [error, setError] = useState<string | null>(null);

  const recording = useAudioRecording();
  const player = useAudioPlayback();

  const toggleRecord = useCallback(async () => {
    setError(null);
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}

    if (!recording.isRecording) {
      await recording.start();
      return;
    }
    const out = await recording.stop();
    if (!out) {
      setError("Aucun enregistrement");
      return;
    }
    setBusy(true);
    try {
      const result = await api<{ text: string }>("/transcribe", {
        method: "POST",
        body: { audio_base64: out.base64, mime_type: out.mimeType, language: "fr" },
      });
      if (mode === "stt") {
        setTranscript(result.text);
      } else if (mode === "conversation") {
        setConv((prev) => [
          ...prev,
          { id: String(Date.now()), speaker: "entendant", text: result.text, ts: Date.now() },
        ]);
      }
    } catch (e: any) {
      setError(e?.message ?? "Erreur");
    } finally {
      setBusy(false);
    }
  }, [recording, mode]);

  const speakText = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      setError(null);
      setBusy(true);
      try {
        const res = await api<{ audio_base64: string }>("/tts", {
          method: "POST",
          body: { text, voice: "nova", speed: 1.0 },
        });
        await player.playBase64(res.audio_base64, "mp3");
        try {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch {}
      } catch (e: any) {
        setError(e?.message ?? "Erreur de synthèse");
      } finally {
        setBusy(false);
      }
    },
    [player],
  );

  const sendDeafTurn = useCallback(async () => {
    if (!ttsText.trim()) return;
    const text = ttsText.trim();
    setTtsText("");
    setConv((prev) => [
      ...prev,
      { id: String(Date.now()), speaker: "sourd", text, ts: Date.now() },
    ]);
    await speakText(text);
  }, [ttsText, speakText]);

  const copyToClipboard = useCallback(async (text: string) => {
    await Clipboard.setStringAsync(text);
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {}
  }, []);

  const durationLabel = useMemo(() => {
    const s = Math.floor(recording.durationMs / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }, [recording.durationMs]);

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.greeting}>Bonjour {user?.full_name?.split(" ")[0] || "👋"}</Text>
        <Text style={styles.title}>Communiquer</Text>
      </View>

      <View style={styles.modeBar}>
        {MODE_TABS.map((tab) => {
          const active = mode === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => setMode(tab.id)}
              style={[styles.modeChip, active && styles.modeChipActive]}
              testID={`mode-tab-${tab.id}`}
            >
              <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {mode === "stt" && (
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.recordCard}>
            <Text style={styles.cardLabel}>Appuyez pour démarrer</Text>
            <View style={styles.recordVisual}>
              <Pressable
                onPress={toggleRecord}
                disabled={busy}
                style={({ pressed }) => [
                  styles.recordButton,
                  recording.isRecording && styles.recordButtonActive,
                  pressed && { transform: [{ scale: 0.95 }] },
                ]}
                testID="stt-record-button"
              >
                {busy ? (
                  <ActivityIndicator color="#FFF" size="large" />
                ) : recording.isRecording ? (
                  <Square size={42} color="#FFF" fill="#FFF" />
                ) : (
                  <Mic size={48} color="#FFF" strokeWidth={2.4} />
                )}
              </Pressable>
              {recording.isRecording && (
                <View style={styles.pulseRing} pointerEvents="none" />
              )}
            </View>
            <Text style={styles.duration}>
              {recording.isRecording ? `Enregistrement… ${durationLabel}` : "Prêt à écouter"}
            </Text>
            {recording.permissionGranted === false && (
              <Text style={styles.permWarn}>
                <MicOff size={14} color={colors.danger} /> Permission micro requise. Activez-la
                dans les réglages.
              </Text>
            )}
          </View>

          <View style={styles.transcriptCard} testID="stt-transcript-card">
            <View style={styles.transcriptHeader}>
              <Text style={styles.cardLabel}>Transcription</Text>
              {transcript ? (
                <Pressable
                  onPress={() => copyToClipboard(transcript)}
                  testID="stt-copy-button"
                  style={styles.iconBtn}
                >
                  <Copy size={18} color={colors.textSecondary} />
                </Pressable>
              ) : null}
            </View>
            <Text style={styles.transcriptText} testID="stt-transcript-text">
              {transcript ||
                "La parole captée sera affichée ici, en temps réel, dès que vous arrêtez l'enregistrement."}
            </Text>
            {transcript ? (
              <Pressable
                onPress={() => speakText(transcript)}
                style={styles.actionRow}
                testID="stt-replay-button"
              >
                <Volume2 size={18} color={colors.primary} />
                <Text style={styles.actionRowText}>Réécouter en synthèse vocale</Text>
              </Pressable>
            ) : null}
          </View>
          {error && <Text style={styles.errorText}>{error}</Text>}
        </ScrollView>
      )}

      {mode === "tts" && (
        <KeyboardAwareScrollView contentContainerStyle={styles.scroll} bottomOffset={120}>
          <View style={styles.ttsCard}>
            <Text style={styles.cardLabel}>Écrivez votre message</Text>
            <TextInput
              testID="tts-input"
              value={ttsText}
              onChangeText={setTtsText}
              placeholder="Tapez ici puis appuyez sur Parler…"
              placeholderTextColor={colors.textMuted}
              multiline
              style={styles.ttsInput}
            />
            <Pressable
              onPress={() => speakText(ttsText)}
              disabled={busy || !ttsText.trim()}
              style={({ pressed }) => [
                styles.bigCta,
                (busy || !ttsText.trim()) && { opacity: 0.5 },
                pressed && { opacity: 0.85 },
              ]}
              testID="tts-speak-button"
            >
              {busy ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <>
                  <Play size={22} color="#FFF" fill="#FFF" />
                  <Text style={styles.bigCtaText}>Parler à voix haute</Text>
                </>
              )}
            </Pressable>
            <Text style={styles.helper}>
              Votre téléphone prononcera ces mots à voix haute pour votre interlocuteur.
            </Text>
          </View>
          {error && <Text style={styles.errorText}>{error}</Text>}
        </KeyboardAwareScrollView>
      )}

      {mode === "conversation" && (
        <View style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={styles.convScroll}
            testID="conversation-feed"
          >
            {conv.length === 0 ? (
              <View style={styles.emptyConv}>
                <ArrowDownUp size={28} color={colors.textMuted} />
                <Text style={styles.emptyTitle}>Conversation alternée</Text>
                <Text style={styles.emptyDesc}>
                  Appuyez sur le micro pour transcrire ce que votre interlocuteur dit, puis
                  écrivez votre réponse et touchez « Parler » pour qu'il l'entende.
                </Text>
              </View>
            ) : (
              conv.map((t) => (
                <View
                  key={t.id}
                  style={[
                    styles.bubble,
                    t.speaker === "sourd" ? styles.bubbleMe : styles.bubbleThem,
                  ]}
                >
                  <Text
                    style={[
                      styles.bubbleLabel,
                      t.speaker === "sourd" && { color: "#FFF" },
                    ]}
                  >
                    {t.speaker === "sourd" ? "Vous" : "Interlocuteur"}
                  </Text>
                  <Text
                    style={[
                      styles.bubbleText,
                      t.speaker === "sourd" && { color: "#FFF" },
                    ]}
                  >
                    {t.text}
                  </Text>
                </View>
              ))
            )}
          </ScrollView>

          <KeyboardAwareScrollView
            contentContainerStyle={styles.convInputWrap}
            bottomOffset={20}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.convRow}>
              <Pressable
                onPress={toggleRecord}
                style={[
                  styles.recordPill,
                  recording.isRecording && { backgroundColor: colors.danger },
                ]}
                disabled={busy}
                testID="conv-record-button"
              >
                {busy ? (
                  <ActivityIndicator color="#FFF" />
                ) : recording.isRecording ? (
                  <Square size={20} color="#FFF" fill="#FFF" />
                ) : (
                  <Mic size={22} color="#FFF" />
                )}
              </Pressable>
              <TextInput
                testID="conv-input"
                value={ttsText}
                onChangeText={setTtsText}
                placeholder="Votre réponse…"
                placeholderTextColor={colors.textMuted}
                style={styles.convInput}
                onSubmitEditing={sendDeafTurn}
                returnKeyType="send"
              />
              <Pressable
                onPress={sendDeafTurn}
                disabled={!ttsText.trim() || busy}
                style={[styles.sendBtn, (!ttsText.trim() || busy) && { opacity: 0.4 }]}
                testID="conv-send-button"
              >
                <Volume2 size={22} color="#FFF" />
              </Pressable>
            </View>
            {error && <Text style={styles.errorText}>{error}</Text>}
          </KeyboardAwareScrollView>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 8 },
  greeting: { ...typography.label, color: colors.textSecondary },
  title: { ...typography.h1, color: colors.text, marginTop: 4 },
  modeBar: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  modeChip: {
    flex: 1,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.bgAlt,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  modeChipActive: { backgroundColor: colors.text },
  modeChipText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: "700",
  },
  modeChipTextActive: { color: "#FFF" },
  scroll: { padding: 20, gap: 16, paddingBottom: 100 },
  recordCard: {
    backgroundColor: colors.bgScanner,
    borderRadius: radii.xl,
    padding: 32,
    alignItems: "center",
    gap: 16,
    ...shadows.md,
  },
  cardLabel: {
    ...typography.label,
    color: "rgba(255,255,255,0.7)",
  },
  recordVisual: { position: "relative", alignItems: "center", justifyContent: "center" },
  recordButton: {
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.md,
  },
  recordButtonActive: { backgroundColor: colors.danger },
  pulseRing: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 4,
    borderColor: "rgba(217,72,15,0.5)",
  },
  duration: { color: "#FFF", fontSize: 16, fontWeight: "700" },
  permWarn: { color: colors.warning, fontSize: 13 },
  transcriptCard: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 200,
    gap: 12,
  },
  transcriptHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  transcriptText: {
    ...typography.bodyLg,
    color: colors.text,
    minHeight: 80,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.bgAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 8,
  },
  actionRowText: { color: colors.primary, fontWeight: "700", fontSize: 15 },
  ttsCard: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    padding: 22,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 14,
  },
  ttsInput: {
    minHeight: 160,
    backgroundColor: colors.bgAlt,
    borderRadius: radii.lg,
    padding: 16,
    fontSize: 18,
    lineHeight: 26,
    color: colors.text,
    textAlignVertical: "top",
  },
  bigCta: {
    height: 60,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    ...shadows.md,
  },
  bigCtaText: { color: "#FFF", fontSize: 18, fontWeight: "800" },
  helper: { ...typography.small, color: colors.textSecondary, textAlign: "center" },
  errorText: {
    color: colors.danger,
    fontWeight: "600",
    textAlign: "center",
    paddingTop: 8,
  },
  convScroll: {
    padding: 20,
    paddingBottom: 24,
    gap: 12,
  },
  emptyConv: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyTitle: { ...typography.h3, color: colors.text, marginTop: 8 },
  emptyDesc: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: "center",
    maxWidth: 320,
  },
  bubble: {
    maxWidth: "85%",
    padding: 14,
    borderRadius: 20,
    gap: 4,
  },
  bubbleMe: {
    alignSelf: "flex-end",
    backgroundColor: colors.primary,
    borderBottomRightRadius: 6,
  },
  bubbleThem: {
    alignSelf: "flex-start",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 6,
  },
  bubbleLabel: {
    ...typography.label,
    color: colors.textSecondary,
    fontSize: 11,
  },
  bubbleText: { ...typography.body, color: colors.text },
  convInputWrap: { padding: 12 },
  convRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderRadius: radii.pill,
    paddingLeft: 6,
    paddingRight: 6,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 8,
    ...shadows.sm,
  },
  recordPill: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  convInput: {
    flex: 1,
    fontSize: 16,
    color: colors.text,
    paddingVertical: 12,
  },
  sendBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});
