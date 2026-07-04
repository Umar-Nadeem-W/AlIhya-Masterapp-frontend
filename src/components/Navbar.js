import { View, Text, Pressable, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "../context/AuthContext";

export default function Navbar({ navigation, route }) {
  const { user, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const title = route?.name === "App" ? route.params?.name : "AlIhya";

  return (
    <View style={[styles.container, { paddingTop: insets.top + 10 }]}>
      <Text style={styles.brand}>{title}</Text>

      <View style={styles.right}>
        <Text style={styles.username}>{user?.username}</Text>
        <Pressable onPress={() => navigation.navigate("Dashboard")}>
          <Text style={styles.link}>Home</Text>
        </Pressable>
        <Pressable onPress={logout}>
          <Text style={styles.logoutLink}>Logout</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    backgroundColor: "#fff",
  },
  brand: {
    fontSize: 18,
    fontWeight: "700",
  },
  right: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  username: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
  },
  link: {
    color: "#2563eb",
    fontSize: 14,
    fontWeight: "600",
  },
  logoutLink: {
    color: "#dc2626",
    fontSize: 14,
    fontWeight: "600",
  },
});
