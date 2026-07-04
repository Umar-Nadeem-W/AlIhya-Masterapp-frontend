import { useCallback, useEffect, useState } from "react";
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import client from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function DashboardScreen({ navigation }) {
  const { user, logout } = useAuth();
  const [apps, setApps] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadApps = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const { data } = await client.get("/api/apps");
      setApps(data);
    } catch (err) {
      setError(err.response?.data?.error || "Unable to load apps.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hi, {user.fullName}</Text>
          <Text style={styles.role}>{user.role}</Text>
        </View>
        <Pressable onPress={logout}>
          <Text style={styles.logout}>Log out</Text>
        </Pressable>
      </View>

      {isLoading && <ActivityIndicator style={styles.centerSpacing} />}
      {error && <Text style={styles.error}>{error}</Text>}

      {!isLoading && !error && (
        <FlatList
          data={apps}
          keyExtractor={(item) => String(item.id)}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>No apps available for your role yet.</Text>}
          renderItem={({ item }) => (
            <Pressable
              style={styles.card}
              onPress={() => navigation.navigate("App", { slug: item.slug, name: item.name })}
            >
              <Text style={styles.cardTitle}>{item.name}</Text>
              {item.description && <Text style={styles.cardDescription}>{item.description}</Text>}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  greeting: { fontSize: 20, fontWeight: "700" },
  role: { fontSize: 13, color: "#6b7280", textTransform: "capitalize" },
  logout: { color: "#dc2626", fontWeight: "600" },
  centerSpacing: { marginTop: 40 },
  error: { color: "#dc2626", marginTop: 20, textAlign: "center" },
  empty: { color: "#6b7280", marginTop: 40, textAlign: "center" },
  list: { paddingBottom: 24 },
  row: { gap: 12 },
  card: {
    flex: 1,
    backgroundColor: "#f3f4f6",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    minHeight: 100,
  },
  cardTitle: { fontSize: 16, fontWeight: "700", marginBottom: 4 },
  cardDescription: { fontSize: 13, color: "#6b7280" },
});
