import { useCallback, useState } from "react";
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { listAttempts } from "./api";
import { totalScore } from "./scoring";

// Student's past SCORED assignments — tap through to the full per-answer
// breakdown (AttemptDetailScreen's read-only view).
export default function StudentReports({ navigation }) {
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setAttempts(await listAttempts({ status: "scored" }));
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't load reports.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;

  return (
    <View style={styles.container}>
      {error && <Text style={styles.error}>{error}</Text>}
      <FlatList
        data={attempts}
        keyExtractor={(item) => `${item.attempt_id}`}
        ListEmptyComponent={<Text style={styles.empty}>No scored assignments yet.</Text>}
        renderItem={({ item }) => (
          <Pressable style={styles.card} onPress={() => navigation.navigate("AttemptDetail", { attemptId: item.attempt_id })}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle} numberOfLines={1}>{item.template_name || "Untitled"}</Text>
              <Text style={styles.cardSub}>{new Date(item.submitted_at).toLocaleDateString()}</Text>
            </View>
            <View style={styles.scorePill}>
              <Text style={styles.scoreText}>{totalScore(item) ?? "—"}</Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  error: { color: "#dc2626", marginBottom: 12 },
  empty: { color: "#6b7280", marginTop: 40, textAlign: "center" },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: "#f3f4f6", borderRadius: 10, padding: 12, marginBottom: 10 },
  cardTitle: { fontSize: 15, fontWeight: "600", color: "#111827" },
  cardSub: { fontSize: 12, color: "#6b7280", marginTop: 2 },
  scorePill: { backgroundColor: "#dcfce7", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 6 },
  scoreText: { fontSize: 14, fontWeight: "700", color: "#166534" },
});
