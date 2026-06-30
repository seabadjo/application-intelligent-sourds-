import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import {
  Bell,
  CheckCircle2,
  MapPin,
  Phone,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";

import { api, EmergencyContact } from "@/src/api";
import { colors, radii, shadows, typography } from "@/src/theme";

export default function SOS() {
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [relationship, setRelationship] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [triggered, setTriggered] = useState(false);
  const [triggerCountdown, setTriggerCountdown] = useState<number | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const scale = useRef(new Animated.Value(1)).current;

  const loadContacts = useCallback(async () => {
    try {
      const c = await api<EmergencyContact[]>("/contacts");
      setContacts(c);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1.06,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [scale]);

  const cancelCountdown = useCallback(() => {
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setTriggerCountdown(null);
    Vibration.cancel();
  }, []);

  const fireSOS = useCallback(async () => {
    cancelCountdown();
    setError(null);
    setTriggered(true);
    Vibration.vibrate([0, 400, 200, 400, 200, 400]);
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch {}
    let lat: number | null = null;
    let lon: number | null = null;
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.granted) {
        const loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        lat = loc.coords.latitude;
        lon = loc.coords.longitude;
      }
    } catch {
      // ignore
    }
    try {
      await api("/sos/trigger", {
        method: "POST",
        body: { latitude: lat, longitude: lon, note: "Alerte SOS depuis SOURDATE" },
      });
      setSuccess(
        contacts.length > 0
          ? `${contacts.length} contact${contacts.length > 1 ? "s" : ""} notifié${
              contacts.length > 1 ? "s" : ""
            } · Position partagée.`
          : "Alerte enregistrée. Ajoutez des contacts pour les notifier.",
      );
    } catch (e: any) {
      setError(e?.message ?? "Erreur");
    }
  }, [cancelCountdown, contacts.length]);

  const startCountdown = useCallback(() => {
    if (triggerCountdown !== null) {
      cancelCountdown();
      return;
    }
    setTriggerCountdown(3);
    Vibration.vibrate([0, 200, 100, 200], false);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch {}
    countdownRef.current = setInterval(() => {
      setTriggerCountdown((c) => {
        if (c === null) return null;
        if (c <= 1) {
          if (countdownRef.current) clearInterval(countdownRef.current);
          fireSOS();
          return null;
        }
        try {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        } catch {}
        return c - 1;
      });
    }, 1000);
  }, [triggerCountdown, cancelCountdown, fireSOS]);

  const addContact = useCallback(async () => {
    setError(null);
    if (!name.trim() || !phone.trim()) {
      setError("Nom et téléphone sont requis.");
      return;
    }
    setSubmitting(true);
    try {
      await api<EmergencyContact>("/contacts", {
        method: "POST",
        body: {
          name: name.trim(),
          phone: phone.trim(),
          relationship: relationship.trim() || null,
        },
      });
      setName("");
      setPhone("");
      setRelationship("");
      setAdding(false);
      await loadContacts();
    } catch (e: any) {
      setError(e?.message ?? "Erreur");
    } finally {
      setSubmitting(false);
    }
  }, [name, phone, relationship, loadContacts]);

  const removeContact = useCallback(
    async (id: string) => {
      try {
        await api(`/contacts/${id}`, { method: "DELETE" });
        await loadContacts();
      } catch {
        // ignore
      }
    },
    [loadContacts],
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.kicker}>Urgence</Text>
          <Text style={styles.title}>Bouton SOS</Text>
          <Text style={styles.subtitle}>
            Appuyez fermement pour partager votre position et alerter vos proches.
          </Text>
        </View>

        <View style={styles.sosWrap}>
          <Animated.View style={[styles.sosGlow, { transform: [{ scale }] }]} />
          <Pressable
            onPressIn={startCountdown}
            onPressOut={() => {
              if (triggerCountdown !== null && triggerCountdown > 0) {
                cancelCountdown();
              }
            }}
            style={({ pressed }) => [
              styles.sosBtn,
              pressed && { transform: [{ scale: 0.97 }] },
            ]}
            testID="sos-trigger-button"
          >
            <ShieldAlert size={68} color="#FFF" strokeWidth={2.4} />
            <Text style={styles.sosLabel}>
              {triggerCountdown !== null
                ? `Envoi dans ${triggerCountdown}…`
                : "MAINTENIR POUR ENVOYER"}
            </Text>
          </Pressable>
        </View>

        {success && (
          <View style={styles.successBox} testID="sos-success-banner">
            <CheckCircle2 size={22} color={colors.success} />
            <View style={{ flex: 1 }}>
              <Text style={styles.successTitle}>SOS envoyé</Text>
              <Text style={styles.successText}>{success}</Text>
            </View>
            <Pressable onPress={() => setSuccess(null)} style={styles.smallX}>
              <X size={18} color={colors.success} />
            </Pressable>
          </View>
        )}
        {error && <Text style={styles.errorText}>{error}</Text>}

        <View style={styles.tipRow}>
          <MapPin size={18} color={colors.textSecondary} />
          <Text style={styles.tipText}>
            Votre position GPS est partagée à vos contacts à chaque déclenchement.
          </Text>
        </View>

        <View style={styles.contactsHeader}>
          <Text style={styles.cardLabel}>Contacts d'urgence</Text>
          <Pressable
            onPress={() => setAdding(true)}
            style={styles.addBtn}
            testID="sos-add-contact-button"
          >
            <Plus size={18} color="#FFF" />
            <Text style={styles.addText}>Ajouter</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 12 }} />
        ) : contacts.length === 0 ? (
          <View style={styles.emptyContacts}>
            <Bell size={28} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Aucun contact</Text>
            <Text style={styles.emptyDesc}>
              Ajoutez au moins une personne de confiance qui sera prévenue en cas d'alerte.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10, paddingHorizontal: 20 }}>
            {contacts.map((c) => (
              <View key={c.id} style={styles.contactRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {c.name.split(" ").map((p) => p[0]).slice(0, 2).join("")}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.contactName}>{c.name}</Text>
                  <Text style={styles.contactMeta}>
                    {c.phone}
                    {c.relationship ? ` · ${c.relationship}` : ""}
                  </Text>
                </View>
                <Pressable
                  onPress={() => Linking.openURL(`tel:${c.phone}`)}
                  style={styles.callBtn}
                  testID={`contact-call-${c.id}`}
                >
                  <Phone size={18} color="#FFF" />
                </Pressable>
                <Pressable
                  onPress={() => removeContact(c.id)}
                  style={styles.deleteBtn}
                  testID={`contact-delete-${c.id}`}
                >
                  <Trash2 size={18} color={colors.danger} />
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={adding} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <KeyboardAwareScrollView
            contentContainerStyle={styles.modalScroll}
            bottomOffset={20}
          >
            <View style={styles.modalSheet}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Nouveau contact</Text>
                <Pressable
                  onPress={() => setAdding(false)}
                  style={styles.smallX}
                  testID="modal-close-button"
                >
                  <X size={20} color={colors.textSecondary} />
                </Pressable>
              </View>
              <Text style={styles.label}>Nom</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Aïssatou C."
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                testID="contact-name-input"
              />
              <Text style={styles.label}>Téléphone</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                placeholder="+225 07 00 00 00 00"
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
                style={styles.input}
                testID="contact-phone-input"
              />
              <Text style={styles.label}>Lien (optionnel)</Text>
              <TextInput
                value={relationship}
                onChangeText={setRelationship}
                placeholder="Famille, médecin, ami…"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                testID="contact-relationship-input"
              />
              {error && <Text style={styles.errorText}>{error}</Text>}
              <Pressable
                onPress={addContact}
                disabled={submitting}
                style={[styles.modalCta, submitting && { opacity: 0.6 }]}
                testID="contact-save-button"
              >
                {submitting ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={styles.modalCtaText}>Enregistrer</Text>
                )}
              </Pressable>
            </View>
          </KeyboardAwareScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingBottom: 100 },
  header: { paddingHorizontal: 24, paddingTop: 14, paddingBottom: 8 },
  kicker: { ...typography.label, color: colors.danger },
  title: { ...typography.h1, color: colors.text, marginTop: 4 },
  subtitle: { ...typography.body, color: colors.textSecondary, marginTop: 6 },

  sosWrap: { alignItems: "center", justifyContent: "center", paddingVertical: 24 },
  sosGlow: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(201,42,42,0.18)",
  },
  sosBtn: {
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 24,
    shadowColor: colors.danger,
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  sosLabel: {
    color: "#FFF",
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 1.5,
    textAlign: "center",
  },
  successBox: {
    marginHorizontal: 20,
    backgroundColor: colors.successSoft,
    borderRadius: radii.lg,
    padding: 14,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.success,
  },
  successTitle: { color: colors.success, fontWeight: "800", fontSize: 15 },
  successText: { color: colors.text, fontSize: 14, marginTop: 2 },
  smallX: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  tipRow: {
    marginHorizontal: 20,
    marginTop: 12,
    padding: 12,
    backgroundColor: colors.bgAlt,
    borderRadius: radii.md,
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
  },
  tipText: { flex: 1, color: colors.textSecondary, fontSize: 14 },

  contactsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 12,
  },
  cardLabel: { ...typography.label, color: colors.textSecondary },
  addBtn: {
    flexDirection: "row",
    backgroundColor: colors.text,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.pill,
    gap: 6,
    alignItems: "center",
  },
  addText: { color: "#FFF", fontWeight: "800", fontSize: 14 },

  emptyContacts: {
    marginHorizontal: 20,
    paddingVertical: 30,
    paddingHorizontal: 24,
    backgroundColor: colors.bgAlt,
    borderRadius: radii.lg,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: { ...typography.h3, color: colors.text, marginTop: 8 },
  emptyDesc: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: "center",
  },

  contactRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    padding: 12,
    borderRadius: radii.lg,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.primary, fontWeight: "800", fontSize: 16 },
  contactName: { ...typography.body, color: colors.text, fontWeight: "700" },
  contactMeta: { ...typography.small, color: colors.textSecondary, marginTop: 2 },
  callBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
  },

  modalBackdrop: { flex: 1, backgroundColor: "rgba(12,16,26,0.45)", justifyContent: "flex-end" },
  modalScroll: { flexGrow: 1, justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: 24,
    gap: 10,
    ...shadows.md,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  modalTitle: { ...typography.h2, color: colors.text },
  label: { ...typography.label, color: colors.textSecondary, marginTop: 4 },
  input: {
    height: 56,
    paddingHorizontal: 16,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.bgAlt,
    borderRadius: radii.md,
  },
  modalCta: {
    marginTop: 12,
    height: 56,
    backgroundColor: colors.primary,
    borderRadius: radii.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCtaText: { color: "#FFF", fontSize: 17, fontWeight: "800" },

  errorText: { color: colors.danger, textAlign: "center", padding: 12 },
});
