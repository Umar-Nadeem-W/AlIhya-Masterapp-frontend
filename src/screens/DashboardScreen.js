import { useMemo, useState } from "react";
import { View, Text, TextInput, FlatList, Pressable, StyleSheet } from "react-native";
import { APPS } from "../data/apps";

export default function DashboardScreen({ navigation }) {
  const [query, setQuery] = useState("");

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return APPS.filter((app) => app.name.toLowerCase().includes(q)).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [query]);

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.search}
        placeholder="Search apps..."
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
      />

      <FlatList
        data={filteredApps}
        keyExtractor={(item) => item.slug}
        numColumns={4}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>No apps match your search.</Text>}
        renderItem={({ item }) => (
          <Pressable
            style={styles.card}
            onPress={() => navigation.navigate("App", { name: item.name, slug: item.slug })}
          >
            <View style={styles.imagePlaceholder}>
              <Text style={styles.imagePlaceholderText}>🖼</Text>
            </View>
            <Text style={styles.cardTitle}>{item.name}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  search: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 16,
    fontSize: 16,
  },
  list: { paddingBottom: 24 },
  row: { gap: 10, justifyContent: "flex-start" },
  empty: { color: "#6b7280", marginTop: 40, textAlign: "center" },
  card: {
    width: "23%",
    backgroundColor: "#f3f4f6",
    borderRadius: 10,
    padding: 8,
    marginBottom: 10,
    alignItems: "center",
  },
  imagePlaceholder: {
    width: "100%",
    aspectRatio: 1,
    backgroundColor: "#e5e7eb",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  imagePlaceholderText: { fontSize: 22 },
  cardTitle: { fontSize: 12, fontWeight: "600", textAlign: "center" },
});
