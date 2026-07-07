import { useMemo, useState } from "react";
import { View, Text, TextInput, FlatList, Pressable, StyleSheet, Alert } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { useAuth } from "../../context/AuthContext";

// Math Workbooks — editor view.
// Templates are held in local state for now (no backend yet); the add flow
// picks a PDF, and each template preview has Edit / Delete actions.
export default function MathWorkbooksScreen() {
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [templates, setTemplates] = useState([]);

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => t.name.toLowerCase().includes(q));
  }, [templates, query]);

  const handleAddTemplate = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: "application/pdf",
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;

    const file = result.assets[0];
    setTemplates((prev) => [
      ...prev,
      { id: `${Date.now()}`, name: file.name, uri: file.uri },
    ]);
  };

  const handleEdit = (template) => {
    // TODO: real edit flow (rename, replace PDF, edit bounding boxes) once the backend is wired.
    Alert.alert("Edit template", `Editing "${template.name}" isn't wired up yet.`);
  };

  const handleDelete = (template) => {
    setTemplates((prev) => prev.filter((t) => t.id !== template.id));
  };

  // Only the editor view is built for now.
  if (user?.role !== "editor") {
    return (
      <View style={styles.centered}>
        <Text style={styles.mutedText}>Math Workbooks — {user?.role} view coming soon.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <TextInput
          style={styles.search}
          placeholder="Search templates..."
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Pressable style={styles.addButton} onPress={handleAddTemplate}>
          <Text style={styles.addButtonText}>＋</Text>
        </Pressable>
      </View>

      <FlatList
        data={filteredTemplates}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {templates.length === 0
              ? "No templates yet. Tap ＋ to add a PDF."
              : "No templates match your search."}
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.templateCard}>
            <View style={styles.templatePreview}>
              <Text style={styles.templateIcon}>📄</Text>
            </View>
            <Text style={styles.templateName} numberOfLines={1}>
              {item.name}
            </Text>
            <View style={styles.templateActions}>
              <Pressable style={styles.actionButton} onPress={() => handleEdit(item)}>
                <Text style={styles.editText}>Edit</Text>
              </Pressable>
              <Pressable style={styles.actionButton} onPress={() => handleDelete(item)}>
                <Text style={styles.deleteText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  mutedText: { color: "#6b7280", fontSize: 15 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  search: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: "#2563eb",
    alignItems: "center",
    justifyContent: "center",
  },
  addButtonText: { color: "#fff", fontSize: 24, fontWeight: "600", lineHeight: 28 },
  list: { paddingBottom: 24 },
  empty: { color: "#6b7280", marginTop: 40, textAlign: "center" },
  templateCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f3f4f6",
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  templatePreview: {
    width: 48,
    height: 48,
    borderRadius: 6,
    backgroundColor: "#e5e7eb",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  templateIcon: { fontSize: 22 },
  templateName: { flex: 1, fontSize: 15, fontWeight: "600", color: "#111827" },
  templateActions: { flexDirection: "row", gap: 8 },
  actionButton: { paddingHorizontal: 10, paddingVertical: 6 },
  editText: { color: "#2563eb", fontWeight: "600" },
  deleteText: { color: "#dc2626", fontWeight: "600" },
});
