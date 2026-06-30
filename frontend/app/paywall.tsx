import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
  Check,
  Crown,
  LogOut,
  Radio,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api } from "@/src/api";
import { useAuth } from "@/src/contexts/AuthContext";
import { colors, radii, shadows, typography } from "@/src/theme";

const HERO =
  "https://images.unsplash.com/photo-1744880034743-7d75853080ea?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2Nzd8MHwxfHNlYXJjaHwyfHxhZnJpY2FuJTIwcGVyc29uJTIwdXNpbmclMjBzbWFydHBob25lJTIwc21pbGluZ3xlbnwwfHx8fDE3ODI4MTgwMzZ8MA&ixlib=rb-4.1.0&q=85";

const BENEFITS = [
  { icon: Radio, text: "Détection illimitée des sons environnementaux" },
  { icon: ShieldAlert, text: "Bouton SOS avec GPS et contacts d'urgence" },
  { icon: Sparkles, text: "Transcription voix → texte instantanée" },
  { icon: Crown, text: "Synthèse vocale haute qualité (9 voix)" },
];

export default function Paywall() {
  const router = useRouter();
  const params = useLocalSearchParams<{ session_id?: string; result?: string }>();
  const { user, subscription, refresh, signOut } = useAuth();
  const [loading, setLoading] = useState(false);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollingRef = useRef(false);

  const startCheckout = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const res = await api<{ url: string; session_id: string }>("/subscription/checkout", {
        method: "POST",
        body: { months: 1 },
      });
      const result = await WebBrowser.openBrowserAsync(res.url);
      // After browser closes, poll the backend a few times.
      setPolling(true);
      pollingRef.current = true;
      let attempts = 0;
      const tick = async (): Promise<void> => {
        attempts += 1;
        if (!pollingRef.current || attempts > 20) {
          pollingRef.current = false;
          setPolling(false);
          await refresh();
          return;
        }
        try {
          const status = await api<any>(`/subscription/checkout/${res.session_id}`);
          if (status.status === "paid") {
            pollingRef.current = false;
            setPolling(false);
            await refresh();
            router.replace("/(tabs)");
            return;
          }
        } catch {
          // ignore
        }
        setTimeout(tick, 2000);
      };
      tick();
    } catch (e: any) {
      setError(e?.message ?? "Erreur de paiement");
    } finally {
      setLoading(false);
    }
  }, [refresh, router]);

  // If returning from a Stripe redirect with session_id, poll
  useEffect(() => {
    if (params.session_id && params.result === "success") {
      (async () => {
        try {
          await api(`/subscription/checkout/${params.session_id}`);
          await refresh();
          router.replace("/(tabs)");
        } catch {}
      })();
    }
  }, [params.session_id, params.result, refresh, router]);

  const isExpired = subscription?.state === "expired";

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {!isExpired && (
          <Pressable
            onPress={() => router.back()}
            style={styles.closeBtn}
            testID="paywall-close-button"
          >
            <X size={22} color={colors.text} />
          </Pressable>
        )}

        <View style={styles.hero}>
          <Image source={{ uri: HERO }} style={styles.heroImg} contentFit="cover" />
          <View style={styles.heroOverlay} />
          <View style={styles.heroContent}>
            <View style={styles.heroBadge}>
              <Sparkles size={14} color={colors.primary} />
              <Text style={styles.heroBadgeText}>PREMIUM</Text>
            </View>
            <Text style={styles.heroTitle}>
              Vivez SOURDATE {"\n"}sans limite.
            </Text>
          </View>
        </View>

        {isExpired ? (
          <View style={styles.expiredBanner}>
            <Text style={styles.expiredTitle}>Votre essai gratuit est terminé</Text>
            <Text style={styles.expiredText}>
              Pour continuer à utiliser SOURDATE, abonnez-vous pour 1 mois ou plus.
            </Text>
          </View>
        ) : subscription?.state === "trial" ? (
          <View style={styles.trialBanner}>
            <Text style={styles.trialText}>
              ✨ Il vous reste <Text style={{ fontWeight: "900" }}>{subscription?.days_remaining} jour(s)</Text>{" "}
              d'essai gratuit. Continuez avec Premium pour ne rien manquer.
            </Text>
          </View>
        ) : null}

        <View style={styles.priceCard}>
          <Text style={styles.priceLabel}>Premium · 1 mois</Text>
          <View style={styles.priceRow}>
            <Text style={styles.priceCurrency}>2 000</Text>
            <Text style={styles.priceUnit}>FCFA</Text>
            <Text style={styles.pricePer}>/ mois</Text>
          </View>
          <Text style={styles.priceNote}>Paiement sécurisé · Annulable à tout moment</Text>
        </View>

        <View style={styles.benefits}>
          {BENEFITS.map(({ icon: Icon, text }, i) => (
            <View key={i} style={styles.benefitRow}>
              <View style={styles.benefitIcon}>
                <Check size={18} color={colors.success} strokeWidth={3} />
              </View>
              <View style={[styles.benefitIcon, { backgroundColor: colors.primarySoft }]}>
                <Icon size={18} color={colors.primary} />
              </View>
              <Text style={styles.benefitText}>{text}</Text>
            </View>
          ))}
        </View>

        <Pressable
          onPress={startCheckout}
          disabled={loading || polling}
          style={({ pressed }) => [
            styles.cta,
            (loading || polling || pressed) && { opacity: 0.85 },
          ]}
          testID="paywall-subscribe-button"
        >
          {loading || polling ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <ActivityIndicator color="#FFF" />
              <Text style={styles.ctaText}>
                {polling ? "Vérification du paiement…" : "Préparation…"}
              </Text>
            </View>
          ) : (
            <Text style={styles.ctaText}>S'abonner maintenant</Text>
          )}
        </Pressable>

        {error && <Text style={styles.errorText}>{error}</Text>}

        <Text style={styles.legal}>
          Le paiement est traité de manière sécurisée par Stripe. Vous pouvez gérer ou
          annuler votre abonnement à tout moment depuis votre profil.
        </Text>

        {isExpired && (
          <Pressable onPress={signOut} style={styles.signOutLink} testID="paywall-signout">
            <LogOut size={16} color={colors.textSecondary} />
            <Text style={styles.signOutText}>Se déconnecter</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: 32 },
  closeBtn: {
    position: "absolute",
    top: 16,
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(253,253,251,0.95)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 5,
    ...shadows.sm,
  },
  hero: {
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: radii.xl,
    overflow: "hidden",
    height: 260,
    ...shadows.md,
  },
  heroImg: { width: "100%", height: "100%" },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(12,16,26,0.4)",
  },
  heroContent: {
    position: "absolute",
    left: 22,
    right: 22,
    bottom: 22,
    gap: 12,
  },
  heroBadge: {
    flexDirection: "row",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: "rgba(253,236,226,0.95)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    alignItems: "center",
  },
  heroBadgeText: {
    color: colors.primary,
    fontWeight: "900",
    fontSize: 12,
    letterSpacing: 1,
  },
  heroTitle: {
    color: "#FFF",
    fontSize: 32,
    fontWeight: "900",
    lineHeight: 38,
  },
  expiredBanner: {
    backgroundColor: colors.dangerSoft,
    padding: 16,
    margin: 16,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  expiredTitle: { color: colors.danger, fontSize: 16, fontWeight: "800" },
  expiredText: { color: colors.text, marginTop: 4 },
  trialBanner: {
    backgroundColor: colors.primarySoft,
    padding: 16,
    margin: 16,
    borderRadius: radii.lg,
  },
  trialText: { color: colors.text, fontSize: 15 },
  priceCard: {
    marginHorizontal: 16,
    backgroundColor: colors.text,
    borderRadius: radii.xl,
    padding: 22,
    gap: 6,
  },
  priceLabel: {
    ...typography.label,
    color: "rgba(255,255,255,0.7)",
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    marginTop: 4,
  },
  priceCurrency: { color: "#FFF", fontSize: 44, fontWeight: "900" },
  priceUnit: { color: "#FFF", fontSize: 18, fontWeight: "800", paddingBottom: 6 },
  pricePer: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 16,
    fontWeight: "700",
    paddingBottom: 8,
    marginLeft: 4,
  },
  priceNote: { color: "rgba(255,255,255,0.6)", fontSize: 13 },
  benefits: { paddingHorizontal: 20, paddingTop: 24, gap: 14 },
  benefitRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  benefitIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.successSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  benefitText: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "500" },
  cta: {
    marginHorizontal: 16,
    marginTop: 24,
    height: 64,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    alignItems: "center",
    justifyContent: "center",
    ...shadows.md,
  },
  ctaText: { color: "#FFF", fontSize: 18, fontWeight: "800" },
  legal: {
    paddingHorizontal: 24,
    paddingTop: 12,
    color: colors.textMuted,
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18,
  },
  errorText: {
    color: colors.danger,
    paddingHorizontal: 24,
    paddingTop: 8,
    textAlign: "center",
  },
  signOutLink: {
    marginTop: 16,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  signOutText: { color: colors.textSecondary, fontSize: 14 },
});
