import { useCallback, useEffect, useState } from "react";
import { View, Text, FlatList, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { listAttempts, listTemplates, updateAttemptTemplate, deleteAttempt } from "./api";

// Student's submitted-but-not-yet-scored assignments. The only edit allowed
// is reassigning the template; both edit and delete require confirmation.
export default function StudentPending() {
  const [attempts, setAttempts] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  // Which row has a panel open, and which panel.
  const [panel, setPanel] = useState({ id: null, mode: null }); // mode: "edit" | "delete"
  const [editTemplateId, setEditTemplateId] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setAttempts(await listAttempts({ status: "submitted" }));
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't load pending submissions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    listTemplates().then((all) => setTemplates(all.filter((t) => t.status === "published"))).catch(() => {});
  }, []);

  const openEdit = (attempt) => {
    setPanel({ id: attempt.attempt_id, mode: "edit" });
    setEditTemplateId(attempt.template_id);
  };
  const openDelete = (attempt) => setPanel({ id: attempt.attempt_id, mode: "delete" });
  const closePanel = () => setPanel({ id: null, mode: null });

  const confirmEdit = async (attemptId) => {
    setBusyId(attemptId);
    setError(null);
    try {
      await updateAttemptTemplate(attemptId, editTemplateId);
      closePanel();
      await load();
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't change the template.");
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async (attemptId) => {
    setBusyId(attemptId);
    setError(null);
    try {
      await deleteAttempt(attemptId);
      closePanel();
      await load();
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't delete the submission.");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;

  return (
    <View style={styles.container}>
      {error && <Text style={styles.error}>{error}</Text>}
      <FlatList
        data={attempts}
        keyExtractor={(item) => `${item.attempt_id}`}
        ListEmptyComponent={<Text style={styles.empty}>Nothing pending — all your submissions have been marked.</Text>}
        renderItem={({ item }) => {
          const open = panel.id === item.attempt_id;
          const busy = busyId === item.attempt_id;
          return (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle} numberOfLines={1}>{item.template_name || "Untitled"}</Text>
                  <Text style={styles.cardSub}>Submitted {new Date(item.submitted_at).toLocaleDateString()}</Text>
                </View>
                <View style={styles.rowActions}>
                  <Pressable style={styles.actionButton} onPress={() => openEdit(item)}>
                    <Text style={styles.actionText}>Edit submission</Text>
                  </Pressable>
                  <Pressable style={styles.deleteButton} onPress={() => openDelete(item)}>
                    <Text style={styles.deleteText}>Delete Submission</Text>
                  </Pressable>
                </View>
              </View>

              {open && panel.mode === "edit" && (
                <View style={styles.panel}>
                  <Text style={styles.panelLabel}>Change template to:</Text>
                  <View style={styles.templateList}>
                    {templates.map((t) => (
                      <Pressable
                        key={t.template_id}
                        style={[styles.templateChip, editTemplateId === t.template_id && styles.templateChipActive]}
                        onPress={() => setEditTemplateId(t.template_id)}
                      >
                        <Text style={[styles.templateChipText, editTemplateId === t.template_id && styles.templateChipTextActive]}>
                          {t.name || "Untitled"}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.confirmText}>
                    Reassign this submission to "{templates.find((t) => t.template_id === editTemplateId)?.name}"? Any OCR grading already run on it will be cleared.
                  </Text>
                  <View style={styles.panelActions}>
                    <Pressable style={styles.cancelButton} onPress={closePanel} disabled={busy}>
                      <Text style={styles.cancelButtonText}>Cancel</Text>
                    </Pressable>
                    <Pressable style={[styles.confirmButton, busy && styles.busy]} onPress={() => confirmEdit(item.attempt_id)} disabled={busy}>
                      {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmButtonText}>Confirm change</Text>}
                    </Pressable>
                  </View>
                </View>
              )}

              {open && panel.mode === "delete" && (
                <View style={styles.panel}>
                  <Text style={styles.confirmText}>Delete this submission? This cannot be undone.</Text>
                  <View style={styles.panelActions}>
                    <Pressable style={styles.cancelButton} onPress={closePanel} disabled={busy}>
                      <Text style={styles.cancelButtonText}>Cancel</Text>
                    </Pressable>
                    <Pressable style={[styles.deleteConfirmButton, busy && styles.busy]} onPress={() => confirmDelete(item.attempt_id)} disabled={busy}>
                      {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmButtonText}>Yes, delete</Text>}
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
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
  card: { backgroundColor: "#f3f4f6", borderRadius: 10, padding: 12, marginBottom: 10 },
  cardHeader: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: "600", color: "#111827" },
  cardSub: { fontSize: 12, color: "#6b7280", marginTop: 2 },
  rowActions: { flexDirection: "row", gap: 8 },
  actionButton: { paddingHorizontal: 10, paddingVertical: 8, backgroundColor: "#e5e7eb", borderRadius: 6 },
  actionText: { color: "#374151", fontWeight: "600", fontSize: 12 },
  deleteButton: { paddingHorizontal: 10, paddingVertical: 8, backgroundColor: "#fee2e2", borderRadius: 6 },
  deleteText: { color: "#dc2626", fontWeight: "600", fontSize: 12 },
  panel: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: "#e5e7eb" },
  panelLabel: { fontSize: 12, color: "#6b7280", marginBottom: 8 },
  templateList: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 },
  templateChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: "#d1d5db", backgroundColor: "#fff" },
  templateChipActive: { backgroundColor: "#dbeafe", borderColor: "#2563eb" },
  templateChipText: { fontSize: 12, color: "#374151" },
  templateChipTextActive: { color: "#1d4ed8", fontWeight: "700" },
  confirmText: { fontSize: 13, color: "#111827", marginBottom: 10 },
  panelActions: { flexDirection: "row", gap: 10 },
  cancelButton: { flex: 1, borderRadius: 8, paddingVertical: 10, alignItems: "center", backgroundColor: "#e5e7eb" },
  cancelButtonText: { color: "#374151", fontWeight: "600", fontSize: 13 },
  confirmButton: { flex: 1, borderRadius: 8, paddingVertical: 10, alignItems: "center", backgroundColor: "#2563eb" },
  deleteConfirmButton: { flex: 1, borderRadius: 8, paddingVertical: 10, alignItems: "center", backgroundColor: "#dc2626" },
  confirmButtonText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  busy: { opacity: 0.7 },
});
