import { Redirect } from "expo-router";
import { ActivityIndicator, View, Text, StyleSheet } from "react-native";

import { useAuth } from "@/src/contexts/AuthContext";
import { colors, typography } from "@/src/theme";

export default function Index() {
  const { user, loading, subscription } = useAuth();

  if (loading) {
    return (
      <View style={styles.container} testID="splash-screen">
        <Text style={styles.brand}>SOURDATE</Text>
        <Text style={styles.tagline}>Communiquer · Se déplacer · Rester en sécurité</Text>
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 24 }} />
      </View>
    );
  }

  if (!user) return <Redirect href="/auth/welcome" />;
  if (subscription?.state === "expired") return <Redirect href="/paywall" />;
  return <Redirect href="/(tabs)" />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  brand: { ...typography.h1, color: colors.text, letterSpacing: 4 },
  tagline: {
    ...typography.body,
    color: colors.textSecondary,
    marginTop: 12,
    textAlign: "center",
  },
});
