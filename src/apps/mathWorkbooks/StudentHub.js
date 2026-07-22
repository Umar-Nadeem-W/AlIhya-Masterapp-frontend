import { View, Text, Pressable, StyleSheet } from "react-native";

const OPTIONS = [
  {
    route: "StudentReports",
    icon: "📊",
    title: "View Reports",
    desc: "See the score and correct/incorrect marking for each question on your past assignments.",
  },
  {
    route: "StudentUpload",
    icon: "⬆️",
    title: "Upload New Assignment",
    desc: "Pick a template, attach your worked-on assignment, and submit it.",
  },
  {
    route: "StudentPending",
    icon: "⏳",
    title: "Pending Evaluation",
    desc: "Assignments you've submitted that a teacher hasn't marked yet. Edit or delete them here.",
  },
];

// Student's Math Workbooks landing page — three entry points.
export default function StudentHub({ navigation }) {
  return (
    <View style={styles.container}>
      {OPTIONS.map((o) => (
        <Pressable key={o.route} style={styles.card} onPress={() => navigation.navigate(o.route)}>
          <Text style={styles.icon}>{o.icon}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{o.title}</Text>
            <Text style={styles.desc}>{o.desc}</Text>
          </View>
          <Text style={styles.chevron}>›</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 12 },
  card: {
    flexDirection: "row", alignItems: "center", gap: 14,
    backgroundColor: "#f3f4f6", borderRadius: 12, padding: 18,
  },
  icon: { fontSize: 28 },
  title: { fontSize: 16, fontWeight: "700", color: "#111827", marginBottom: 4 },
  desc: { fontSize: 13, color: "#6b7280" },
  chevron: { fontSize: 24, color: "#9ca3af" },
});
