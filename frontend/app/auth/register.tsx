import { Link, useRouter } from "expo-router";
import { ArrowLeft, Lock, Mail, User } from "lucide-react-native";
import { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAuth } from "@/src/contexts/AuthContext";
import { colors, radii, shadows, typography } from "@/src/theme";

export default function Register() {
  const router = useRouter();
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!fullName || !email || !password) {
      setError("Tous les champs sont obligatoires.");
      return;
    }
    if (password.length < 6) {
      setError("Le mot de passe doit contenir au moins 6 caractères.");
      return;
    }
    setLoading(true);
    try {
      await signUp(email.trim(), password, fullName.trim());
      router.replace("/");
    } catch (e: any) {
      setError(e?.message || "Inscription impossible");
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <KeyboardAwareScrollView contentContainerStyle={styles.scroll} bottomOffset={24}>
        <Pressable onPress={() => router.back()} style={styles.back} testID="register-back">
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>Bienvenue 🌿</Text>
        <Text style={styles.subtitle}>
          Créez votre compte pour démarrer votre essai gratuit de 7 jours.
        </Text>

        <View style={styles.field}>
          <Text style={styles.label}>Nom complet</Text>
          <View style={styles.inputWrap}>
            <User size={20} color={colors.textSecondary} />
            <TextInput
              testID="register-fullname-input"
              value={fullName}
              onChangeText={setFullName}
              placeholder="Aïssatou Coulibaly"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="words"
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Email</Text>
          <View style={styles.inputWrap}>
            <Mail size={20} color={colors.textSecondary} />
            <TextInput
              testID="register-email-input"
              value={email}
              onChangeText={setEmail}
              placeholder="vous@exemple.com"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              style={styles.input}
            />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Mot de passe (min 6 caractères)</Text>
          <View style={styles.inputWrap}>
            <Lock size={20} color={colors.textSecondary} />
            <TextInput
              testID="register-password-input"
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              style={styles.input}
            />
          </View>
        </View>

        {error && (
          <View style={styles.errorBox} testID="register-error">
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <Pressable
          onPress={submit}
          disabled={loading}
          style={({ pressed }) => [
            styles.cta,
            (pressed || loading) && { opacity: 0.85 },
          ]}
          testID="register-submit-button"
        >
          {loading ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <Text style={styles.ctaText}>Commencer l'essai gratuit</Text>
          )}
        </Pressable>

        <Text style={styles.legal}>
          En créant un compte, vous acceptez nos conditions d'utilisation et notre
          politique de confidentialité. Aucune carte requise pour l'essai.
        </Text>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Déjà inscrit ?</Text>
          <Link href="/auth/login" asChild>
            <Pressable testID="register-go-login">
              <Text style={styles.footerLink}>Se connecter</Text>
            </Pressable>
          </Link>
        </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 24, gap: 18 },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.bgAlt,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  title: { ...typography.h1, color: colors.text },
  subtitle: { ...typography.bodyLg, color: colors.textSecondary, marginBottom: 8 },
  field: { gap: 8 },
  label: { ...typography.label, color: colors.textSecondary },
  inputWrap: {
    height: 60,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radii.lg,
  },
  input: { flex: 1, color: colors.text, fontSize: 17, fontWeight: "500" },
  errorBox: {
    backgroundColor: colors.dangerSoft,
    padding: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: { color: colors.danger, fontWeight: "600" },
  cta: {
    height: 60,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
    ...shadows.md,
  },
  ctaText: { color: "#FFF", fontSize: 18, fontWeight: "800" },
  legal: {
    ...typography.small,
    color: colors.textMuted,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    marginTop: 4,
  },
  footerText: { color: colors.textSecondary, fontSize: 15 },
  footerLink: { color: colors.primary, fontSize: 15, fontWeight: "700" },
});
