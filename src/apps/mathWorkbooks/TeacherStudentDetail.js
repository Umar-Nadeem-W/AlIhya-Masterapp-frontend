import { useCallback, useMemo, useState } from "react";
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { listAttempts } from "./api";
import { totalScore } from "./scoring";

// One student's full submission history + a summary, reached by tapping a
// tile on TeacherStudentReports. Shows every submission (any grader, any
// status) — not just the ones this teacher scored — since it's the
// student's report, not the teacher's grading queue.
export default function TeacherStudentDetail({ route, navigation }) {
  const { studentId } = route.params;
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setAttempts(await listAttempts({ student_id: studentId }));
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't load this student's submissions.");
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const summary = useMemo(() => {
    const scored = attempts.filter((a) => a.status === "scored");
    const scores = scored.map(totalScore).filter((s) => s !== null);
    const average = scores.length ? scores.reduce((sum, s) => sum + s, 0) / scores.length : null;
    return {
      total: attempts.length,
      scoredCount: scored.length,
      pendingCount: attempts.length - scored.length,
      average,
    };
  }, [attempts]);

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;

  return (
    <View style={styles.container}>
      {error && <Text style={styles.error}>{error}</Text>}

      <View style={styles.summaryCard}>
        <View style={styles.summaryStat}>
          <Text style={styles.summaryValue}>{summary.total}</Text>
          <Text style={styles.summaryLabel}>Total</Text>
        </View>
        <View style={styles.summaryStat}>
          <Text style={styles.summaryValue}>{summary.scoredCount}</Text>
          <Text style={styles.summaryLabel}>Scored</Text>
        </View>
        <View style={styles.summaryStat}>
          <Text style={styles.summaryValue}>{summary.pendingCount}</Text>
          <Text style={styles.summaryLabel}>Pending</Text>
        </View>
        <View style={styles.summaryStat}>
          <Text style={styles.summaryValue}>{summary.average !== null ? summary.average.toFixed(1) : "—"}</Text>
          <Text style={styles.summaryLabel}>Avg score</Text>
        </View>
      </View>

      <FlatList
        data={attempts}
        keyExtractor={(item) => `${item.attempt_id}`}
        ListEmptyComponent={<Text style={styles.empty}>No submissions yet.</Text>}
        renderItem={({ item }) => {
          const score = totalScore(item);
          return (
            <Pressable style={styles.card} onPress={() => navigation.navigate("AttemptDetail", { attemptId: item.attempt_id })}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle} numberOfLines={1}>{item.template_name || "Untitled"}</Text>
                <Text style={styles.cardSub}>{new Date(item.submitted_at).toLocaleDateString()}</Text>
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
  summaryCard: {
    flexDirection: "row", backgroundColor: "#f3f4f6", borderRadius: 12,
    paddingVertical: 16, marginBottom: 16,
  },
  summaryStat: { flex: 1, alignItems: "center" },
  summaryValue: { fontSize: 20, fontWeight: "700", color: "#111827" },
  summaryLabel: { fontSize: 12, color: "#6b7280", marginTop: 2 },
  card: { flexDirection: "row", alignItems: "center", backgroundColor: "#f3f4f6", borderRadius: 10, padding: 12, marginBottom: 10 },
  cardTitle: { fontSize: 15, fontWeight: "600", color: "#111827" },
  cardSub: { fontSize: 12, color: "#6b7280", marginTop: 2 },
  statusPill: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  submittedPill: { backgroundColor: "#fef3c7" },
  scoredPill: { backgroundColor: "#dcfce7" },
  statusText: { fontSize: 12, fontWeight: "600" },
  submittedText: { color: "#92400e" },
  scoredText: { color: "#166534" },
});
