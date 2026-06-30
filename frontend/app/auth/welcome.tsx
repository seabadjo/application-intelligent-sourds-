import { Image } from "expo-image";
import { Link } from "expo-router";
import { ArrowRight, Ear, MapPin, ShieldCheck } from "lucide-react-native";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, radii, shadows, spacing, typography } from "@/src/theme";

const HERO_IMAGE =
  "https://images.unsplash.com/photo-1655720358097-673f2a952cb7?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NDk1NzZ8MHwxfHNlYXJjaHwxfHxhZnJpY2FuJTIwZGVhZiUyMHNpZ24lMjBsYW5ndWFnZXxlbnwwfHx8fDE3ODI4MTgwMzZ8MA&ixlib=rb-4.1.0&q=85";

const FEATURES = [
  {
    icon: Ear,
    title: "Communiquer",
    description: "Transcription instantanée et synthèse vocale en français.",
    color: colors.primary,
  },
  {
    icon: ShieldCheck,
    title: "Détection des sons",
    description: "Alertes visuelles pour sirènes, alarmes, sonnettes et plus encore.",
    color: colors.danger,
  },
  {
    icon: MapPin,
    title: "Bouton SOS",
    description: "Position GPS partagée aux contacts d'urgence en un appui.",
    color: colors.success,
  },
];

export default function Welcome() {
  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.heroWrap}>
          <Image source={{ uri: HERO_IMAGE }} style={styles.hero} contentFit="cover" />
          <View style={styles.heroOverlay} />
          <View style={styles.heroBadge} testID="welcome-brand">
            <Text style={styles.heroBadgeText}>SOURDATE</Text>
          </View>
        </View>

        <View style={styles.content}>
          <Text style={styles.tagline} testID="welcome-tagline">
            Communiquer · Se déplacer · Rester en sécurité
          </Text>
          <Text style={styles.title}>
            L'autonomie {"\n"}au bout des {"\n"}<Text style={{ color: colors.primary }}>doigts.</Text>
          </Text>
          <Text style={styles.subtitle}>
            Une seule application pour aider les personnes sourdes et malentendantes à
            communiquer, se déplacer et rester en sécurité.
          </Text>

          <View style={styles.features}>
            {FEATURES.map(({ icon: Icon, title, description, color }) => (
              <View key={title} style={styles.featureRow}>
                <View style={[styles.featureIcon, { backgroundColor: color + "1A" }]}>
                  <Icon size={26} color={color} strokeWidth={2.4} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.featureTitle}>{title}</Text>
                  <Text style={styles.featureDesc}>{description}</Text>
                </View>
              </View>
            ))}
          </View>

          <Link href="/auth/register" asChild>
            <View style={styles.ctaPrimary} testID="welcome-register-btn">
              <Text style={styles.ctaPrimaryText}>Créer mon compte</Text>
              <ArrowRight size={22} color="#FFF" strokeWidth={2.8} />
            </View>
          </Link>

          <Link href="/auth/login" asChild>
            <View style={styles.ctaSecondary} testID="welcome-login-btn">
              <Text style={styles.ctaSecondaryText}>J'ai déjà un compte</Text>
            </View>
          </Link>

          <Text style={styles.trialNote}>
            ✨ Essai gratuit de 7 jours · Sans engagement
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: 32 },
  heroWrap: {
    height: 280,
    margin: 16,
    borderRadius: radii.xl,
    overflow: "hidden",
    backgroundColor: colors.bgAlt,
    ...shadows.md,
  },
  hero: { width: "100%", height: "100%" },
  heroOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(12,16,26,0.18)",
  },
  heroBadge: {
    position: "absolute",
    top: 20,
    left: 20,
    backgroundColor: "rgba(253,253,251,0.94)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  heroBadgeText: { ...typography.label, color: colors.text },
  content: { paddingHorizontal: 24, paddingTop: 8 },
  tagline: {
    ...typography.label,
    color: colors.primary,
    marginBottom: 14,
  },
  title: {
    ...typography.h1,
    color: colors.text,
    fontSize: 40,
    lineHeight: 46,
    marginBottom: 14,
  },
  subtitle: {
    ...typography.bodyLg,
    color: colors.textSecondary,
    marginBottom: spacing(3),
  },
  features: { gap: spacing(2), marginBottom: spacing(3) },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radii.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  featureIcon: {
    width: 52,
    height: 52,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
  },
  featureTitle: { ...typography.h3, color: colors.text },
  featureDesc: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  ctaPrimary: {
    height: 60,
    borderRadius: radii.lg,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    marginTop: spacing(1),
    ...shadows.md,
  },
  ctaPrimaryText: { color: "#FFF", fontSize: 18, fontWeight: "800" },
  ctaSecondary: {
    height: 60,
    borderRadius: radii.lg,
    borderWidth: 2,
    borderColor: colors.borderDark,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  ctaSecondaryText: { color: colors.text, fontSize: 17, fontWeight: "700" },
  trialNote: {
    ...typography.small,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: 16,
  },
});
