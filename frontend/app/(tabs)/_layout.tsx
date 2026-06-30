import { Redirect, Tabs } from "expo-router";
import { MessageCircle, Radio, ShieldAlert, User } from "lucide-react-native";
import { Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@/src/contexts/AuthContext";
import { colors } from "@/src/theme";

export default function TabsLayout() {
  const { user, subscription } = useAuth();
  const insets = useSafeAreaInsets();

  if (!user) return <Redirect href="/auth/welcome" />;
  if (subscription?.state === "expired") return <Redirect href="/paywall" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: "700", marginTop: 2 },
        tabBarStyle: {
          backgroundColor: colors.bg,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 64 + insets.bottom,
          paddingBottom: insets.bottom + 6,
          paddingTop: 8,
          ...Platform.select({ ios: {}, android: { elevation: 4 } }),
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Communiquer",
          tabBarIcon: ({ color }) => <MessageCircle size={24} color={color} strokeWidth={2.4} />,
        }}
      />
      <Tabs.Screen
        name="detection"
        options={{
          title: "Détection",
          tabBarIcon: ({ color }) => <Radio size={24} color={color} strokeWidth={2.4} />,
        }}
      />
      <Tabs.Screen
        name="sos"
        options={{
          title: "SOS",
          tabBarIcon: ({ focused }) => (
            <View style={styles.sosBadge}>
              <ShieldAlert size={26} color={focused ? "#FFF" : "#FFF"} strokeWidth={2.6} />
            </View>
          ),
          tabBarLabelStyle: { fontSize: 12, fontWeight: "800", color: colors.danger },
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profil",
          tabBarIcon: ({ color }) => <User size={24} color={color} strokeWidth={2.4} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  sosBadge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -10,
    shadowColor: colors.danger,
    shadowOpacity: 0.5,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
