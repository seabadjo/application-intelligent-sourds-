import * as Haptics from "expo-haptics";
import { Mic, MicOff, Square, Sparkles, Trash2 } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Vibration,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, SoundEvent } from "@/src/api";
import { useAudioRecording } from "@/src/hooks/useAudioRecording";
import { colors, radii, shadows, typography } from "@/src/theme";

const SEVERITY_COLOR: Record<string, string> = {
  info: colors.info,
  warning: colors.warning,
  danger: colors.danger,
  critical: colors.danger,
};

const SEVERITY_BG: Record<string, string> = {
  info: colors.infoSoft,
  warning: colors.warningSoft,
  danger: colors.dangerSoft,
  critical: colors.dangerSoft,
};

export default function Detection() {
  const recording = useAudioRecording();
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<SoundEvent[]>([]);
  const [latest, setLatest] = useState<SoundEvent | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pulse1 = useRef(new Animated.Value(0)).current;
  const pulse2 = useRef(new Animated.Value(0)).current;
  const pulse3 = useRef(new Animated.Value(0)).current;
  const flashAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!scanning) {
      pulse1.stopAnimation();
      pulse2.stopAnimation();
      pulse3.stopAnimation();
      pulse1.setValue(0);
      pulse2.setValue(0);
      pulse3.setValue(0);
      return;
    }
    const loop = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, {
            toValue: 1,
            duration: 2200,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, { toValue: 0, duration: 0, useNativeDriver: true }),
        ]),
      );
    loop(pulse1, 0).start();
    loop(pulse2, 750).start();
    loop(pulse3, 1500).start();
  }, [scanning, pulse1, pulse2, pulse3]);

  // Auto-cycle: record ~5s, classify, repeat while scanning
  const cycleRef = useRef<{ active: boolean }>({ active: false });

  const runCycle = useCallback(async () => {
    while (cycleRef.current.active) {
      try {
        await recording.start();
        // Record ~5 seconds
        await new Promise((r) => setTimeout(r, 5000));
        if (!cycleRef.current.active) {
          await recording.stop();
          break;
        }
        const out = await recording.stop();
        if (!out) continue;
        setBusy(true);
        const ev = await api<SoundEvent>("/classify-sound", {
          method: "POST",
          body: { audio_base64: out.base64, mime_type: out.mimeType },
        });
        setBusy(false);

        if (ev.category !== "unknown" && ev.category !== "silence") {
          setLatest(ev);
          setEvents((prev) => [ev, ...prev].slice(0, 30));
          // Visual flash + vibration on alerts
          Animated.sequence([
            Animated.timing(flashAnim, { toValue: 1, duration: 120, useNativeDriver: false }),
            Animated.timing(flashAnim, { toValue: 0, duration: 240, useNativeDriver: false }),
            Animated.timing(flashAnim, { toValue: 1, duration: 120, useNativeDriver: false }),
            Animated.timing(flashAnim, { toValue: 0, duration: 240, useNativeDriver: false }),
          ]).start();
          if (ev.severity === "critical" || ev.severity === "danger") {
            Vibration.vibrate([0, 300, 150, 300, 150, 600]);
            try {
              await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            } catch {}
          } else if (ev.severity === "warning") {
            Vibration.vibrate([0, 200, 100, 200]);
            try {
              await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            } catch {}
          } else {
            Vibration.vibrate(200);
          }
        }
      } catch (e: any) {
        setBusy(false);
        setError(e?.message ?? "Erreur");
        cycleRef.current.active = false;
        setScanning(false);
        break;
      }
    }
  }, [recording, flashAnim]);

  const toggleScan = useCallback(async () => {
    setError(null);
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    if (scanning) {
      cycleRef.current.active = false;
      setScanning(false);
      if (recording.isRecording) {
        await recording.stop();
      }
    } else {
      cycleRef.current.active = true;
      setScanning(true);
      runCycle();
    }
  }, [scanning, recording, runCycle]);

  const clearAlerts = useCallback(() => {
    setEvents([]);
    setLatest(null);
  }, []);

  const flashBg = flashAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["rgba(0,0,0,0)", "rgba(201,42,42,0.18)"],
  });

  return (
    <View style={{ flex: 1 }}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: flashBg, zIndex: 100 }]}
      />
      <SafeAreaView style={styles.container} edges={["top"]}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Text style={styles.kicker}>Sentinelle sonore</Text>
            <Text style={styles.title}>Détection des sons</Text>
            <Text style={styles.subtitle}>
              Activez le scanner pour être averti des bruits importants autour de vous.
            </Text>
          </View>

          <View style={styles.radarCard}>
            <View style={styles.radarWrap}>
              {[pulse1, pulse2, pulse3].map((val, i) => (
                <Animated.View
                  key={i}
                  pointerEvents="none"
                  style={[
                    styles.pulse,
                    {
                      opacity: val.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }),
                      transform: [
                        {
                          scale: val.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.6, 2.2],
                          }),
                        },
                      ],
                    },
                  ]}
                />
              ))}
              <Pressable
                onPress={toggleScan}
                style={({ pressed }) => [
                  styles.scanBtn,
                  scanning && styles.scanBtnActive,
                  pressed && { transform: [{ scale: 0.97 }] },
                ]}
                testID="detection-toggle-button"
              >
                {busy ? (
                  <ActivityIndicator color="#FFF" size="large" />
                ) : scanning ? (
                  <Square size={42} color="#FFF" fill="#FFF" />
                ) : (
                  <Mic size={50} color="#FFF" strokeWidth={2.4} />
                )}
              </Pressable>
            </View>
            <Text style={styles.statusText}>
              {scanning
                ? busy
                  ? "Analyse en cours…"
                  : "Écoute active. Tapez pour arrêter."
                : "Tapez pour démarrer l'écoute"}
            </Text>
            {recording.permissionGranted === false && (
              <Text style={styles.permWarn}>
                <MicOff size={14} color={colors.warning} /> Autorisation micro requise.
              </Text>
            )}
          </View>

          {latest && (
            <View
              style={[
                styles.latestCard,
                {
                  backgroundColor: SEVERITY_BG[latest.severity] || colors.bgAlt,
                  borderColor: SEVERITY_COLOR[latest.severity] || colors.border,
                },
              ]}
              testID="detection-latest-card"
            >
              <Text style={styles.latestEmoji}>{latest.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.latestKicker}>SON DÉTECTÉ</Text>
                <Text
                  style={[styles.latestTitle, { color: SEVERITY_COLOR[latest.severity] }]}
                >
                  {latest.label_fr}
                </Text>
                <Text style={styles.latestMeta}>
                  Confiance {Math.round(latest.confidence * 100)}% ·{" "}
                  {new Date(latest.detected_at).toLocaleTimeString("fr-FR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </Text>
              </View>
            </View>
          )}

          <View style={styles.legend}>
            <Sparkles size={18} color={colors.primary} />
            <Text style={styles.legendText}>
              Astuce : laissez votre téléphone face au son. L'application capte des extraits
              de 5 secondes pour analyser l'environnement.
            </Text>
          </View>

          <View style={styles.eventsHeader}>
            <Text style={styles.cardLabel}>Historique récent</Text>
            {events.length > 0 && (
              <Pressable
                onPress={clearAlerts}
                style={styles.clearBtn}
                testID="detection-clear-button"
              >
                <Trash2 size={16} color={colors.textSecondary} />
                <Text style={styles.clearText}>Effacer</Text>
              </Pressable>
            )}
          </View>

          {events.length === 0 ? (
            <Text style={styles.emptyHist}>
              Aucun événement détecté pour l'instant.
            </Text>
          ) : (
            <View style={{ gap: 10 }}>
              {events.map((ev, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.eventRow,
                    { borderLeftColor: SEVERITY_COLOR[ev.severity] || colors.border },
                  ]}
                >
                  <Text style={styles.eventEmoji}>{ev.emoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.eventLabel}>{ev.label_fr}</Text>
                    <Text style={styles.eventMeta}>
                      {new Date(ev.detected_at).toLocaleTimeString("fr-FR", {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}{" "}
                      · {Math.round(ev.confidence * 100)}%
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}
          {error && <Text style={styles.errorText}>{error}</Text>}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: 100 },
  header: { paddingHorizontal: 24, paddingTop: 14, paddingBottom: 6 },
  kicker: { ...typography.label, color: colors.primary },
  title: { ...typography.h1, color: colors.text, marginTop: 4 },
  subtitle: { ...typography.body, color: colors.textSecondary, marginTop: 6 },
  radarCard: {
    marginHorizontal: 20,
    marginVertical: 16,
    backgroundColor: colors.bgScanner,
    borderRadius: radii.xl,
    paddingVertical: 36,
    paddingHorizontal: 24,
    alignItems: "center",
    gap: 16,
    ...shadows.md,
  },
  radarWrap: {
    width: 220,
    height: 220,
    alignItems: "center",
    justifyContent: "center",
  },
  pulse: {
    position: "absolute",
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "rgba(217,72,15,0.35)",
  },
  scanBtn: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.md,
  },
  scanBtnActive: { backgroundColor: colors.danger },
  statusText: { color: "#FFF", fontSize: 16, fontWeight: "700" },
  permWarn: { color: colors.warning, fontSize: 13 },
  latestCard: {
    marginHorizontal: 20,
    padding: 18,
    borderRadius: radii.xl,
    borderWidth: 2,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  latestEmoji: { fontSize: 48 },
  latestKicker: {
    ...typography.label,
    color: colors.textSecondary,
    fontSize: 11,
  },
  latestTitle: { ...typography.h2, marginTop: 4 },
  latestMeta: { ...typography.small, color: colors.textSecondary, marginTop: 4 },
  legend: {
    marginHorizontal: 20,
    marginTop: 12,
    padding: 14,
    backgroundColor: colors.primarySoft,
    borderRadius: radii.lg,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  legendText: { flex: 1, color: colors.textSecondary, fontSize: 14, lineHeight: 19 },
  cardLabel: {
    ...typography.label,
    color: colors.textSecondary,
  },
  eventsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 10,
  },
  clearBtn: {
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: colors.bgAlt,
    alignItems: "center",
  },
  clearText: { color: colors.textSecondary, fontWeight: "700", fontSize: 13 },
  emptyHist: {
    paddingHorizontal: 24,
    color: colors.textMuted,
    textAlign: "center",
    paddingVertical: 18,
  },
  eventRow: {
    marginHorizontal: 20,
    padding: 14,
    borderRadius: radii.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  eventEmoji: { fontSize: 30 },
  eventLabel: { ...typography.body, color: colors.text, fontWeight: "700" },
  eventMeta: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  errorText: { color: colors.danger, textAlign: "center", padding: 20 },
});
