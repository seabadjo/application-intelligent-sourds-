import { useRouter } from "expo-router";
import {
  ChevronRight,
  Crown,
  Globe,
  LogOut,
  Mail,
  Shield,
  Sparkles,
  Sun,
  Vibrate,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, User } from "@/src/api";
import { useAuth } from "@/src/contexts/AuthContext";
import { colors, radii, shadows, typography } from "@/src/theme";

export default function Profile() {
  const router = useRouter();
  const { user, subscription, signOut, refresh } = useAuth();
  const [updating, setUpdating] = useState(false);

  const updatePref = useCallback(
    async (key: string, value: any) => {
      if (!user) return;
      setUpdating(true);
      try {
        await api<User>("/auth/me", {
          method: "PATCH",
          body: { preferences: { [key]: value } },
        });
        await refresh();
      } finally {
        setUpdating(false);
      }
    },
    [user, refresh],
  );

  const initials = user
    ? user.full_name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()
    : "?";

  const stateBadge =
    subscription?.state === "active"
      ? { label: "Premium actif", color: colors.success, bg: colors.successSoft }
      : subscription?.state === "trial"
        ? { label: `Essai · ${subscription.days_remaining} j restants`, color: colors.primary, bg: colors.primarySoft }
        : { label: "Essai terminé", color: colors.danger, bg: colors.dangerSoft };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={styles.kicker}>Compte</Text>
        <Text style={styles.title}>Profil</Text>

        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.fullName} testID="profile-fullname">
              {user?.full_name ?? "—"}
            </Text>
            <View style={styles.emailRow}>
              <Mail size={14} color={colors.textSecondary} />
              <Text style={styles.email}>{user?.email}</Text>
            </View>
          </View>
        </View>

        <Pressable
          onPress={() => router.push("/paywall")}
          style={[styles.subCard, { borderColor: stateBadge.color, backgroundColor: stateBadge.bg }]}
          testID="profile-subscription-card"
        >
          <View style={styles.subIcon}>
            <Crown size={26} color={stateBadge.color} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.subTitle, { color: stateBadge.color }]}>
              {stateBadge.label}
            </Text>
            <Text style={styles.subDesc}>
              {subscription?.state === "active"
                ? `Accès Premium jusqu'au ${
                    subscription.subscription_active_until
                      ? new Date(subscription.subscription_active_until).toLocaleDateString("fr-FR")
                      : "—"
                  }`
                : subscription?.state === "trial"
                  ? "Profitez de toutes les fonctionnalités."
                  : "Souscrivez pour réactiver l'application."}
            </Text>
          </View>
          <ChevronRight size={20} color={stateBadge.color} />
        </Pressable>

        <Text style={styles.sectionLabel}>Accessibilité</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Sun size={20} color={colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Flash lumineux</Text>
              <Text style={styles.rowDesc}>Allumer le flash lors d'alertes critiques</Text>
            </View>
            <Switch
              value={!!user?.preferences?.flash_enabled}
              onValueChange={(v) => updatePref("flash_enabled", v)}
              disabled={updating}
              testID="pref-flash"
              trackColor={{ true: colors.primary, false: colors.borderDark }}
              thumbColor="#FFF"
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Vibrate size={20} color={colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Vibrations</Text>
              <Text style={styles.rowDesc}>Retours vibratoires pour les détections</Text>
            </View>
            <Switch
              value={!!user?.preferences?.vibration_enabled}
              onValueChange={(v) => updatePref("vibration_enabled", v)}
              disabled={updating}
              testID="pref-vibration"
              trackColor={{ true: colors.primary, false: colors.borderDark }}
              thumbColor="#FFF"
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Sparkles size={20} color={colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Contraste élevé</Text>
              <Text style={styles.rowDesc}>Améliore la lisibilité des textes</Text>
            </View>
            <Switch
              value={!!user?.preferences?.high_contrast}
              onValueChange={(v) => updatePref("high_contrast", v)}
              disabled={updating}
              testID="pref-contrast"
              trackColor={{ true: colors.primary, false: colors.borderDark }}
              thumbColor="#FFF"
            />
          </View>
        </View>

        <Text style={styles.sectionLabel}>À propos</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Shield size={20} color={colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Sécurité & confidentialité</Text>
              <Text style={styles.rowDesc}>
                Vos enregistrements sont traités en sécurité et ne sont jamais partagés.
              </Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <View style={styles.rowIcon}>
              <Globe size={20} color={colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Langue</Text>
              <Text style={styles.rowDesc}>Français (Côte d'Ivoire)</Text>
            </View>
          </View>
        </View>

        <Pressable onPress={signOut} style={styles.logoutBtn} testID="profile-logout-button">
          <LogOut size={20} color={colors.danger} />
          <Text style={styles.logoutText}>Se déconnecter</Text>
        </Pressable>

        <Text style={styles.version}>SOURDATE v1.0.0 — Pour une vie plus autonome.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 24, paddingBottom: 100, gap: 14 },
  kicker: { ...typography.label, color: colors.textSecondary },
  title: { ...typography.h1, color: colors.text, marginTop: 4 },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    backgroundColor: colors.card,
    padding: 18,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 8,
    ...shadows.sm,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#FFF", fontSize: 22, fontWeight: "800" },
  fullName: { ...typography.h3, color: colors.text },
  emailRow: { flexDirection: "row", gap: 6, alignItems: "center", marginTop: 4 },
  email: { color: colors.textSecondary, fontSize: 14 },
  subCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 18,
    borderRadius: radii.xl,
    borderWidth: 1.5,
    marginTop: 6,
  },
  subIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "rgba(255,255,255,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  subTitle: { fontSize: 17, fontWeight: "800" },
  subDesc: { color: colors.text, fontSize: 13, marginTop: 4 },
  sectionLabel: {
    ...typography.label,
    color: colors.textSecondary,
    marginTop: 10,
    marginLeft: 4,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
  },
  rowIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors.bgAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: "700" },
  rowDesc: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.border, marginLeft: 70 },
  logoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    height: 56,
    borderRadius: radii.lg,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    marginTop: 8,
  },
  logoutText: { color: colors.danger, fontSize: 16, fontWeight: "800" },
  version: {
    textAlign: "center",
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 12,
  },
});
