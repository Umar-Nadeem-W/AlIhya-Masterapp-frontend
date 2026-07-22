import { useCallback, useMemo, useState } from "react";
import { View, Text, TextInput, FlatList, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import * as DocumentPicker from "expo-document-picker";
import { useAuth } from "../../context/AuthContext";
import { listTemplates, createTemplate, deleteTemplate } from "./api";
import StudentHub from "./StudentHub";
import TeacherHub from "./TeacherHub";

const APP_NAME = "Math Workbooks";

// Math Workbooks — editor view. Uploading a PDF creates a draft template on the
// backend and opens the editor.
export default function MathWorkbooksScreen({ navigation }) {
  const { roleForApp } = useAuth();
  const role = roleForApp(APP_NAME);
  const [query, setQuery] = useState("");
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setTemplates(await listTemplates());
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't load templates.");
    } finally {
      setLoading(false);
    }
  }, []);

  // Reload whenever the screen regains focus (e.g. returning from the editor).
  // Only the editor view needs the templates list.
  useFocusEffect(useCallback(() => { if (role === "editor") load(); }, [load, role]));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((t) => (t.name || "").toLowerCase().includes(q));
  }, [templates, query]);

  const handleAdd = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
    if (result.canceled) return;
    setBusy(true);
    setError(null);
    try {
      const created = await createTemplate(result.assets[0]);
      navigation.navigate("TemplateEditor", { templateId: created.template_id });
    } catch (err) {
      setError(err.response?.data?.error || "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteTemplate(id);
      setTemplates((prev) => prev.filter((t) => t.template_id !== id));
    } catch (err) {
      setError(err.response?.data?.error || "Delete failed.");
    }
  };

  if (role === "student") {
    return <StudentHub navigation={navigation} />;
  }
  if (role === "teacher" || role === "admin") {
    return <TeacherHub navigation={navigation} />;
  }
  if (role !== "editor") {
    return (
      <View style={styles.centered}>
        <Text style={styles.mutedText}>Math Workbooks — {role || "your"} view coming soon.</Text>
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
        <Pressable style={[styles.addButton, busy && styles.addButtonBusy]} onPress={handleAdd} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.addButtonText}>＋</Text>}
        </Pressable>
      </View>

      {error && <Text style={styles.error}>{error}</Text>}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => `${item.template_id}`}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {templates.length === 0 ? "No templates yet. Tap ＋ to add a PDF." : "No templates match your search."}
            </Text>
          }
          renderItem={({ item }) => (
            <View style={styles.templateCard}>
              <View style={styles.templatePreview}><Text style={styles.templateIcon}>📄</Text></View>
              <View style={styles.templateInfo}>
                <Text style={styles.templateName} numberOfLines={1}>{item.name || "Untitled template"}</Text>
                <View style={[styles.statusPill, item.status === "published" ? styles.publishedPill : styles.draftPill]}>
                  <Text style={[styles.statusText, item.status === "published" ? styles.publishedText : styles.draftText]}>
                    {item.status}
                  </Text>
                </View>
              </View>
              <View style={styles.templateActions}>
                <Pressable style={styles.actionButton} onPress={() => navigation.navigate("TemplateEditor", { templateId: item.template_id })}>
                  <Text style={styles.editText}>Edit</Text>
                </Pressable>
                <Pressable style={styles.actionButton} onPress={() => handleDelete(item.template_id)}>
                  <Text style={styles.deleteText}>Delete</Text>
                </Pressable>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  mutedText: { color: "#6b7280", fontSize: 15 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 16 },
  search: { flex: 1, borderWidth: 1, borderColor: "#ccc", borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10, fontSize: 16 },
  addButton: { width: 44, height: 44, borderRadius: 8, backgroundColor: "#2563eb", alignItems: "center", justifyContent: "center" },
  addButtonBusy: { opacity: 0.7 },
  addButtonText: { color: "#fff", fontSize: 24, fontWeight: "600", lineHeight: 28 },
  error: { color: "#dc2626", marginBottom: 12 },
  list: { paddingBottom: 24 },
  empty: { color: "#6b7280", marginTop: 40, textAlign: "center" },
  templateCard: { flexDirection: "row", alignItems: "center", backgroundColor: "#f3f4f6", borderRadius: 10, padding: 12, marginBottom: 10 },
  templatePreview: { width: 48, height: 48, borderRadius: 6, backgroundColor: "#e5e7eb", alignItems: "center", justifyContent: "center", marginRight: 12 },
  templateIcon: { fontSize: 22 },
  templateInfo: { flex: 1 },
  templateName: { fontSize: 15, fontWeight: "600", color: "#111827" },
  statusPill: { alignSelf: "flex-start", borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, marginTop: 4 },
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
