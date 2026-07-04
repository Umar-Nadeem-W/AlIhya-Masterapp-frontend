import { View, Text, StyleSheet } from "react-native";

// Placeholder shell. As each app gets built, route on `route.params.slug`
// to a dedicated screen/component here instead of this generic view.
export default function AppScreen({ route }) {
  const { name, slug } = route.params;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{name}</Text>
      <Text style={styles.subtitle}>"{slug}" not built yet — coming soon.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  title: { fontSize: 22, fontWeight: "700", marginBottom: 8 },
  subtitle: { fontSize: 14, color: "#6b7280" },
});
