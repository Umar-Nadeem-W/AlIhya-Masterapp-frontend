import { useCallback, useMemo, useState } from "react";
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useAuth } from "../../context/AuthContext";
import { listAttempts } from "./api";

// Grid of students this teacher has graded at least one assignment for —
// tap a tile to see that student's full submission history (TeacherStudentDetail).
export default function TeacherStudentReports({ navigation }) {
  const { user } = useAuth();
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setAttempts(await listAttempts({ scored_by: user.uuid }));
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't load student reports.");
    } finally {
      setLoading(false);
    }
  }, [user.uuid]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const students = useMemo(() => {
    const byStudent = new Map();
    for (const a of attempts) {
      if (!a.student_id) continue;
      const name = [a.student_first_name, a.student_last_name].filter(Boolean).join(" ") || "Unknown student";
      const entry = byStudent.get(a.student_id) || { student_id: a.student_id, name, count: 0 };
      entry.count += 1;
      byStudent.set(a.student_id, entry);
    }
    return [...byStudent.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [attempts]);

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;

  return (
    <View style={styles.container}>
      {error && <Text style={styles.error}>{error}</Text>}
      <FlatList
        data={students}
        keyExtractor={(item) => `${item.student_id}`}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>You haven't graded any students yet.</Text>}
        renderItem={({ item }) => (
          <Pressable
            style={styles.tile}
            onPress={() => navigation.navigate("TeacherStudentDetail", { studentId: item.student_id, studentName: item.name })}
          >
            <View style={styles.avatar}><Text style={styles.avatarText}>{item.name.charAt(0).toUpperCase()}</Text></View>
            <Text style={styles.tileName} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.tileSub}>{item.count} graded by you</Text>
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
  list: { paddingBottom: 24 },
  row: { gap: 12 },
  tile: {
    flex: 1, alignItems: "center", backgroundColor: "#f3f4f6", borderRadius: 12,
    padding: 18, marginBottom: 12,
  },
  avatar: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: "#2563eb",
    alignItems: "center", justifyContent: "center", marginBottom: 8,
  },
  avatarText: { color: "#fff", fontSize: 18, fontWeight: "700" },
  tileName: { fontSize: 14, fontWeight: "600", color: "#111827", textAlign: "center" },
  tileSub: { fontSize: 12, color: "#6b7280", marginTop: 2, textAlign: "center" },
});
