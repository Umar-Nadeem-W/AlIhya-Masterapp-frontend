import { useCallback, useState } from "react";
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { listAttempts } from "./api";
import { totalScore } from "./scoring";

// How often to re-poll the list while this screen is focused, so a
// checking_locked flag (another teacher opening/closing an attempt) shows up
// without the user having to refresh or navigate away and back.
const POLL_MS = 4000;

// Shared attempts list for the teacher/admin side — a query-param filter and
// an empty-state message are the only things that differ between "New
// Submissions" (status=submitted) and "Previous Returns" (scored_by=me).
export default function TeacherAttemptsList({ navigation, filters, emptyText }) {
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setAttempts(await listAttempts(filters));
      setError(null);
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't load attempts.");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(filters)]);

  useFocusEffect(
    useCallback(() => {
      load();
      const interval = setInterval(load, POLL_MS);
      return () => clearInterval(interval);
    }, [load])
  );

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;

  return (
    <View style={styles.container}>
      {error && <Text style={styles.error}>{error}</Text>}
      <FlatList
        data={attempts}
        keyExtractor={(item) => `${item.attempt_id}`}
        ListEmptyComponent={<Text style={styles.empty}>{emptyText}</Text>}
        renderItem={({ item }) => {
          const score = totalScore(item);
          const studentName = [item.student_first_name, item.student_last_name].filter(Boolean).join(" ") || "Unknown student";
          const locked = item.checking_locked;
          return (
            <Pressable
              style={[styles.card, locked && styles.cardLocked]}
              onPress={() => !locked && navigation.navigate("AttemptDetail", { attemptId: item.attempt_id })}
              disabled={locked}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>{studentName} — {item.template_name || "Untitled"}</Text>
                <Text style={styles.cardSub}>{new Date(item.submitted_at).toLocaleDateString()}</Text>
                {locked && <Text style={styles.lockedText}>Checking underway by another teacher</Text>}
              </View>
              <View style={[styles.statusPill, item.status === "scored" ? styles.scoredPill : styles.submittedPill]}>
                <Text style={[styles.statusText, item.status === "scored" ? styles.scoredText : styles.submittedText]}>
                  {item.status === "scored" && score !== null ? `Scored: ${score}` : "Needs scoring"}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  error: { color: "#dc2626", marginBottom: 12 },
  empty: { color: "#6b7280", marginTop: 40, textAlign: "center" },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: "#f3f4f6", borderRadius: 10, padding: 12, marginBottom: 10 },
  cardLocked: { opacity: 0.6 },
  cardTitle: { fontSize: 15, fontWeight: "600", color: "#111827" },
  cardSub: { fontSize: 12, color: "#6b7280", marginTop: 2 },
  lockedText: { fontSize: 11, fontWeight: "600", color: "#b45309", marginTop: 4 },
  statusPill: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  submittedPill: { backgroundColor: "#fef3c7" },
  scoredPill: { backgroundColor: "#dcfce7" },
  statusText: { fontSize: 12, fontWeight: "600" },
  submittedText: { color: "#92400e" },
  scoredText: { color: "#166534" },
});
