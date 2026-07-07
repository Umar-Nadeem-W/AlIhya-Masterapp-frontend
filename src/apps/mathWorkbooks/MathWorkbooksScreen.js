import { useMemo, useState } from "react";
import { View, Text, TextInput, FlatList, Pressable, StyleSheet } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { useAuth } from "../../context/AuthContext";
import { useTemplates } from "./TemplatesContext";

// Math Workbooks — editor view.
// Uploading a PDF creates a draft template (in the in-memory store standing in
// for the Templates table) and opens the editor. Each template preview has
// Edit / Delete actions.
export default function MathWorkbooksScreen({ navigation }) {
  const { user } = useAuth();
  const { templates, createDraft, deleteTemplate } = useTemplates();
  const [query, setQuery] = useState("");

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => (t.name || t.pdf_name || "").toLowerCase().includes(q));
  }, [templates, query]);

  const handleAddTemplate = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: "application/pdf",
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;

    const file = result.assets[0];
    const id = createDraft({ pdfName: file.name, pdfUri: file.uri, editorId: user?.username });
    navigation.navigate("TemplateEditor", { templateId: id });
  };

  const openEditor = (template) => {
    navigation.navigate("TemplateEditor", { templateId: template.template_id });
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
        keyExtractor={(item) => `${item.template_id}`}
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
            <View style={styles.templateInfo}>
              <Text style={styles.templateName} numberOfLines={1}>
                {item.name || item.pdf_name || "Untitled template"}
              </Text>
              <View style={[styles.statusPill, item.status === "published" ? styles.publishedPill : styles.draftPill]}>
                <Text style={[styles.statusText, item.status === "published" ? styles.publishedText : styles.draftText]}>
                  {item.status}
                </Text>
              </View>
            </View>
            <View style={styles.templateActions}>
              <Pressable style={styles.actionButton} onPress={() => openEditor(item)}>
                <Text style={styles.editText}>Edit</Text>
              </Pressable>
              <Pressable style={styles.actionButton} onPress={() => deleteTemplate(item.template_id)}>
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
  templateInfo: { flex: 1 },
  templateName: { fontSize: 15, fontWeight: "600", color: "#111827" },
  statusPill: {
    alignSelf: "flex-start",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  draftPill: { backgroundColor: "#fef3c7" },
  publishedPill: { backgroundColor: "#dcfce7" },
  statusText: { fontSize: 11, fontWeight: "600", textTransform: "capitalize" },
  draftText: { color: "#92400e" },
  publishedText: { color: "#166534" },
  templateActions: { flexDirection: "row", gap: 8 },
  actionButton: { paddingHorizontal: 10, paddingVertical: 6 },
  editText: { color: "#2563eb", fontWeight: "600" },
  deleteText: { color: "#dc2626", fontWeight: "600" },
});
