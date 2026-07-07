import { useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView } from "react-native";
import { useTemplates } from "./TemplatesContext";
import { BOOKS } from "./books";

// Editor screen for a single template. Shows the Templates-table fields and
// lets the editor fill them in, then Save (draft) or Save & Publish.
// The bounding-box drawing tool + per-box answers are the next build stage.
export default function TemplateEditorScreen({ route, navigation }) {
  const { templateId } = route.params;
  const { getById, updateTemplate } = useTemplates();
  const template = getById(templateId);

  // Guard in case the template was deleted / not found.
  if (!template) {
    return (
      <View style={styles.centered}>
        <Text style={styles.mutedText}>Template not found.</Text>
      </View>
    );
  }

  const [name, setName] = useState(template.name);
  const [pageCount, setPageCount] = useState(template.page_count);
  const [bookId, setBookId] = useState(template.book_id);
  const [bookName, setBookName] = useState(template.book_name);
  const [bookQuery, setBookQuery] = useState("");
  const [bookDropdownOpen, setBookDropdownOpen] = useState(false);
  const [status, setStatus] = useState(template.status);
  const [error, setError] = useState(null);

  const filteredBooks = BOOKS.filter((b) =>
    b.book_name.toLowerCase().includes(bookQuery.trim().toLowerCase())
  );

  const selectBook = (book) => {
    setBookId(book.book_id);
    setBookName(book.book_name);
    setBookDropdownOpen(false);
    setBookQuery("");
  };

  const persist = (patch) => updateTemplate(templateId, patch);

  const handleSaveDraft = () => {
    persist({ name, page_count: pageCount, book_id: bookId, book_name: bookName, status: "draft" });
    navigation.goBack();
  };

  const handleSaveAndPublish = () => {
    const missing = [];
    if (!name.trim()) missing.push("Name");
    if (!`${pageCount}`.trim()) missing.push("Page count");
    if (!bookId) missing.push("Book");

    if (missing.length > 0) {
      setError(`Fill in these fields to publish: ${missing.join(", ")}.`);
      return;
    }

    setError(null);
    persist({ name, page_count: pageCount, book_id: bookId, book_name: bookName, status: "published" });
    navigation.goBack();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {/* Read-only / auto fields */}
      <View style={styles.metaRow}>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Template ID</Text>
          <Text style={styles.metaValue}>#{template.template_id}</Text>
        </View>
        <View style={styles.metaItem}>
          <Text style={styles.metaLabel}>Status</Text>
          <View style={[styles.statusPill, status === "published" ? styles.publishedPill : styles.draftPill]}>
            <Text style={[styles.statusText, status === "published" ? styles.publishedText : styles.draftText]}>
              {status}
            </Text>
          </View>
        </View>
      </View>

      <Text style={styles.label}>PDF link (auto)</Text>
      <View style={styles.readonlyField}>
        <Text style={styles.readonlyText} numberOfLines={1}>{template.pdf_name || template.pdf_link}</Text>
      </View>

      <Text style={styles.label}>Prepared by</Text>
      <View style={styles.readonlyField}>
        <Text style={styles.readonlyText}>{template.editor_id}</Text>
      </View>

      {/* Editable fields */}
      <Text style={styles.label}>Name *</Text>
      <TextInput
        style={styles.input}
        placeholder="Template name"
        value={name}
        onChangeText={setName}
      />

      <Text style={styles.label}>Page count *</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g. 4  (number of pages in the PDF)"
        keyboardType="number-pad"
        value={`${pageCount}`}
        onChangeText={setPageCount}
      />

      <Text style={styles.label}>Book *</Text>
      <Pressable style={styles.input} onPress={() => setBookDropdownOpen((o) => !o)}>
        <Text style={bookName ? styles.readonlyText : styles.placeholderText}>
          {bookName || "Select a book..."}
        </Text>
      </Pressable>
      {bookDropdownOpen && (
        <View style={styles.dropdown}>
          <TextInput
            style={styles.dropdownSearch}
            placeholder="Search books..."
            value={bookQuery}
            onChangeText={setBookQuery}
            autoCapitalize="none"
            autoFocus
          />
          <ScrollView style={styles.dropdownList} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
            {filteredBooks.length === 0 ? (
              <Text style={styles.dropdownEmpty}>No books match.</Text>
            ) : (
              filteredBooks.map((book) => (
                <Pressable key={book.book_id} style={styles.dropdownItem} onPress={() => selectBook(book)}>
                  <Text style={styles.dropdownItemText}>{book.book_name}</Text>
                </Pressable>
              ))
            )}
          </ScrollView>
        </View>
      )}

      {/* Placeholder for the bounding-box tool (next build stage) */}
      <View style={styles.canvasPlaceholder}>
        <Text style={styles.canvasPlaceholderText}>
          Bounding-box editor coming next{"\n"}(draw / pan / lasso / grid, per-box answers)
        </Text>
      </View>

      {error && <Text style={styles.errorText}>{error}</Text>}

      {/* Actions */}
      <View style={styles.actions}>
        <Pressable style={[styles.button, styles.draftButton]} onPress={handleSaveDraft}>
          <Text style={styles.draftButtonText}>Save</Text>
        </Pressable>
        <Pressable style={[styles.button, styles.publishButton]} onPress={handleSaveAndPublish}>
          <Text style={styles.publishButtonText}>Save and publish</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  mutedText: { color: "#6b7280", fontSize: 15 },
  metaRow: { flexDirection: "row", gap: 24, marginBottom: 8 },
  metaItem: { gap: 4 },
  metaLabel: { fontSize: 11, color: "#9ca3af", textTransform: "uppercase", letterSpacing: 0.5 },
  metaValue: { fontSize: 15, fontWeight: "600", color: "#111827" },
  label: { fontSize: 13, fontWeight: "600", color: "#374151", marginTop: 16, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    justifyContent: "center",
  },
  readonlyField: {
    backgroundColor: "#f3f4f6",
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  readonlyText: { fontSize: 15, color: "#374151" },
  placeholderText: { fontSize: 15, color: "#9ca3af" },
  dropdown: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 8,
    marginTop: 4,
    backgroundColor: "#fff",
    overflow: "hidden",
  },
  dropdownSearch: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  dropdownList: { maxHeight: 180 },
  dropdownItem: { paddingHorizontal: 14, paddingVertical: 12 },
  dropdownItemText: { fontSize: 15, color: "#111827" },
  dropdownEmpty: { padding: 14, color: "#9ca3af" },
  statusPill: { alignSelf: "flex-start", borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  draftPill: { backgroundColor: "#fef3c7" },
  publishedPill: { backgroundColor: "#dcfce7" },
  statusText: { fontSize: 11, fontWeight: "600", textTransform: "capitalize" },
  draftText: { color: "#92400e" },
  publishedText: { color: "#166534" },
  canvasPlaceholder: {
    marginTop: 24,
    borderWidth: 2,
    borderColor: "#e5e7eb",
    borderStyle: "dashed",
    borderRadius: 12,
    paddingVertical: 48,
    alignItems: "center",
  },
  canvasPlaceholderText: { color: "#9ca3af", textAlign: "center", fontSize: 13, lineHeight: 20 },
  errorText: { color: "#dc2626", marginTop: 20, fontSize: 14 },
  actions: { flexDirection: "row", gap: 12, marginTop: 16 },
  button: { flex: 1, borderRadius: 8, paddingVertical: 14, alignItems: "center" },
  draftButton: { backgroundColor: "#e5e7eb" },
  draftButtonText: { color: "#374151", fontWeight: "600", fontSize: 15 },
  publishButton: { backgroundColor: "#2563eb" },
  publishButtonText: { color: "#fff", fontWeight: "600", fontSize: 15 },
});
