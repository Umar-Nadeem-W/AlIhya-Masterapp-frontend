import { useEffect, useState } from "react";
import { View, Text, TextInput, Pressable, Image, StyleSheet, ActivityIndicator, Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { listTemplates, submitAttempt, countPdfPages, scanPhoto, pageImageUrl } from "./api";
import CameraCapture from "./CameraCapture";

// A local preview URI for a just-picked asset (web: File -> object URL; native: already has a usable uri).
function previewUri(asset) {
  if (asset.file) return URL.createObjectURL(asset.file);
  return asset.uri;
}

const isPdf = (assets) => assets?.[0]?.mimeType === "application/pdf";

// Guided submit flow: pick a template -> pick your worked assignment (file,
// camera, or photo library) -> if needed, say which of the template's pages
// your upload covers -> confirm (template shown next to your file) ->
// submit only after explicit "Yes".
export default function StudentUpload({ navigation }) {
  const [templates, setTemplates] = useState([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [templateId, setTemplateId] = useState(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [assets, setAssets] = useState(null);
  const [pdfPageCount, setPdfPageCount] = useState(null);
  const [countingPages, setCountingPages] = useState(false);
  const [selectedPageNos, setSelectedPageNos] = useState([]);
  const [pageCountError, setPageCountError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const all = await listTemplates();
        setTemplates(all.filter((t) => t.status === "published"));
      } catch (err) {
        setError(err.response?.data?.error || "Couldn't load templates.");
      } finally {
        setLoadingTemplates(false);
      }
    })();
  }, []);

  const selectedTemplate = templates.find((t) => t.template_id === templateId);
  const filtered = templates.filter((t) => (t.name || "").toLowerCase().includes(query.trim().toLowerCase()));

  // The template's assigned book pages, e.g. [56,57,58,59] — null/empty
  // means the editor hasn't set any, so there's nothing to validate against.
  const templatePages = Array.isArray(selectedTemplate?.page_no) ? selectedTemplate.page_no : null;
  const needsPageCheck = Array.isArray(templatePages) && templatePages.length > 0;

  const uploadedCount = !assets ? null : isPdf(assets) ? pdfPageCount : assets.length;
  const pagePickerNeeded =
    needsPageCheck && !pageCountError && uploadedCount != null && uploadedCount < templatePages.length;
  const pagesResolved =
    !needsPageCheck || (uploadedCount != null && selectedPageNos.length === uploadedCount && uploadedCount > 0);

  const resetPicked = () => {
    setAssets(null);
    setPdfPageCount(null);
    setSelectedPageNos([]);
    setPageCountError(null);
  };

  const selectTemplate = (t) => {
    setTemplateId(t.template_id);
    setDropdownOpen(false);
    setQuery("");
    resetPicked();
  };

  // Validates `count` (images picked, or a PDF's page count) against the
  // template's page_no length. Blocks with an error if too many; if fewer,
  // leaves selectedPageNos empty so the picker below prompts for exactly
  // `count` of them; if it matches exactly, auto-selects all of them.
  function checkPageCount(count, template) {
    const pages = Array.isArray(template?.page_no) ? template.page_no : null;
    if (!pages || !pages.length) { setSelectedPageNos([]); return; }
    if (count > pages.length) {
      setPageCountError(
        `Your files exceed the length of the template (${pages.length} page${pages.length === 1 ? "" : "s"}). Please try again.`
      );
      setAssets(null);
      setPdfPageCount(null);
      return;
    }
    setSelectedPageNos(count === pages.length ? [...pages].sort((a, b) => a - b) : []);
  }

  const uploadPdf = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
    if (result.canceled) return;
    setPageCountError(null);
    setSelectedPageNos([]);
    setAssets(result.assets);
    setPdfPageCount(null);
    setCountingPages(true);
    try {
      const { pages } = await countPdfPages(result.assets[0]);
      setPdfPageCount(pages);
      checkPageCount(pages, selectedTemplate);
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't read that PDF. Please try a different file.");
      setAssets(null);
    } finally {
      setCountingPages(false);
    }
  };

  const uploadPhotos = async () => {
    if (ImagePicker.requestMediaLibraryPermissionsAsync) {
      await ImagePicker.requestMediaLibraryPermissionsAsync();
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true });
    if (result.canceled) return;
    setPageCountError(null);
    setPdfPageCount(null);
    setAssets(result.assets);
    setSelectedPageNos([]);
    checkPageCount(result.assets.length, selectedTemplate);
  };

  // Shared by both camera paths below — runs the freshly captured photo
  // through the backend's auto-crop + black-and-white "scan" filter
  // (CamScanner-style, see backend/python/scan.py), then appends the result
  // onto the existing set (replacing it if the current selection was a PDF,
  // since mixing kinds doesn't make sense for the page-count check) and
  // re-runs that check. Falls back to the raw, unprocessed capture if the
  // scan step fails, so a network hiccup never loses the photo outright.
  // Library uploads ("Upload Photos") deliberately skip this — only photos
  // actually taken with the camera get auto-scanned.
  const addCapturedPhoto = async (asset) => {
    setProcessingPhoto(true);
    let processedAsset = asset;
    try {
      const blob = await scanPhoto(asset);
      const scannedFile = new File([blob], `scan-${Date.now()}.png`, { type: "image/png" });
      processedAsset = { file: scannedFile, mimeType: "image/png", name: scannedFile.name };
    } catch {
      // keep the raw, unprocessed capture
    } finally {
      setProcessingPhoto(false);
    }

    setPageCountError(null);
    setPdfPageCount(null);
    const existingPhotos = assets && !isPdf(assets) ? assets : [];
    const newAssets = [...existingPhotos, processedAsset];
    setAssets(newAssets);
    setSelectedPageNos([]);
    checkPageCount(newAssets.length, selectedTemplate);
  };

  // On web, ImagePicker.launchCameraAsync() doesn't actually open a camera —
  // it just opens the same file-picker dialog as "Upload Photos" with a
  // `capture` hint that most desktop browsers ignore. So on web this opens a
  // real getUserMedia-based capture view instead (CameraCapture.js), which
  // works with any video input the OS exposes, including external/USB
  // webcams. Native platforms keep using the real OS camera via ImagePicker.
  const takePhoto = async () => {
    if (Platform.OS === "web") {
      setCameraOpen(true);
      return;
    }
    if (ImagePicker.requestCameraPermissionsAsync) {
      await ImagePicker.requestCameraPermissionsAsync();
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"] });
    if (result.canceled) return;
    addCapturedPhoto(result.assets[0]);
  };

  // From the web camera modal: a raw File -> the same asset shape web
  // pickers elsewhere on this screen produce ({ file, mimeType, name }).
  const handleWebCapture = (file) => addCapturedPhoto({ file, mimeType: file.type, name: file.name });

  const togglePageNo = (p) => {
    setSelectedPageNos((prev) => {
      if (prev.includes(p)) return prev.filter((x) => x !== p);
      if (uploadedCount != null && prev.length >= uploadedCount) return prev;
      return [...prev, p].sort((a, b) => a - b);
    });
  };

  const confirmSubmit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await submitAttempt(templateId, assets);
      navigation.goBack();
    } catch (err) {
      setError(err.response?.data?.error || "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingTemplates) return <ActivityIndicator style={{ marginTop: 40 }} />;

  return (
    <View style={styles.container}>
      {error && <Text style={styles.error}>{error}</Text>}

      <Text style={styles.label}>1. Select the template</Text>
      <Pressable style={styles.input} onPress={() => setDropdownOpen((o) => !o)}>
        <Text style={selectedTemplate ? styles.readonlyText : styles.placeholderText}>
          {selectedTemplate?.name || "Choose a template..."}
        </Text>
      </Pressable>
      {dropdownOpen && (
        <View style={styles.dropdown}>
          <TextInput style={styles.dropdownSearch} placeholder="Search templates..." value={query} onChangeText={setQuery} autoFocus autoCapitalize="none" />
          {filtered.map((t) => (
            <Pressable key={t.template_id} style={styles.dropdownItem} onPress={() => selectTemplate(t)}>
              <Text>{t.name || "Untitled"}</Text>
            </Pressable>
          ))}
          {filtered.length === 0 && <Text style={styles.dropdownEmpty}>No templates match.</Text>}
        </View>
      )}

      {templateId && (
        <>
          <Text style={[styles.label, { marginTop: 20 }]}>2. Attach your worked-on assignment</Text>
          <View style={styles.actions}>
            <Pressable style={styles.actionButton} onPress={uploadPdf} disabled={countingPages}>
              <Text style={styles.actionText}>Upload PDF</Text>
            </Pressable>
            <Pressable style={styles.actionButton} onPress={uploadPhotos} disabled={countingPages}>
              <Text style={styles.actionText}>Upload Photos</Text>
            </Pressable>
            <Pressable style={styles.actionButton} onPress={takePhoto} disabled={countingPages || processingPhoto}>
              <Text style={styles.actionText}>Take Photo</Text>
            </Pressable>
          </View>
          <Text style={styles.hint}>
            Used a scanner? Choose "Upload PDF" or "Upload Photos" above to submit the scanned file.
          </Text>
          {countingPages && (
            <View style={styles.countingRow}>
              <ActivityIndicator size="small" />
              <Text style={styles.hint}>Checking your PDF's page count…</Text>
            </View>
          )}
          {processingPhoto && !cameraOpen && (
            <View style={styles.countingRow}>
              <ActivityIndicator size="small" />
              <Text style={styles.hint}>Cleaning up your photo…</Text>
            </View>
          )}
          {assets && !isPdf(assets) && (
            <Text style={styles.hint}>{assets.length} photo{assets.length === 1 ? "" : "s"} attached so far.</Text>
          )}
        </>
      )}

      {pageCountError && (
        <View style={styles.errorBlock}>
          <Text style={styles.errorBlockText}>{pageCountError}</Text>
        </View>
      )}

      {assets && pagePickerNeeded && (
        <>
          <Text style={[styles.label, { marginTop: 20 }]}>
            2b. Which page{uploadedCount === 1 ? "" : "s"} of the template does this cover? ({selectedPageNos.length}/{uploadedCount})
          </Text>
          <Text style={styles.hint}>
            This template spans {templatePages.length} pages, but you attached {uploadedCount}. Pick exactly {uploadedCount}.
          </Text>
          <View style={styles.pageCheckList}>
            {templatePages.map((p) => {
              const checked = selectedPageNos.includes(p);
              const disabled = !checked && selectedPageNos.length >= uploadedCount;
              return (
                <Pressable
                  key={p}
                  style={[styles.pageCheckItem, checked && styles.pageCheckItemActive, disabled && styles.pageCheckItemDisabled]}
                  onPress={() => togglePageNo(p)}
                  disabled={disabled}
                >
                  <Text style={styles.pageCheckText}>{checked ? "☑" : "☐"}  Page {p}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      {templateId && assets && assets.length > 0 && pagesResolved && !pageCountError && (
        <>
          <Text style={[styles.label, { marginTop: 20 }]}>3. Confirm</Text>
          <View style={styles.compareRow}>
            <View style={styles.compareCol}>
              <Text style={styles.compareLabel}>Template</Text>
              <Image source={{ uri: pageImageUrl(templateId, 1) }} style={styles.compareImage} resizeMode="contain" />
            </View>
            <View style={styles.compareCol}>
              <Text style={styles.compareLabel}>Your assignment</Text>
              {isPdf(assets) ? (
                <View style={[styles.compareImage, styles.pdfPlaceholder]}>
                  <Text style={styles.pdfPlaceholderText}>📄 {assets[0].name || "worksheet.pdf"}</Text>
                </View>
              ) : (
                assets.map((a, i) => (
                  <Image key={i} source={{ uri: previewUri(a) }} style={styles.compareImage} resizeMode="contain" />
                ))
              )}
            </View>
          </View>

          {needsPageCheck && (
            <Text style={styles.hint}>Pages: {selectedPageNos.join(", ")}</Text>
          )}

          <Text style={styles.confirmText}>
            Are you sure you want to submit this assignment labelled on "{selectedTemplate?.name}"?
          </Text>
          <View style={styles.confirmActions}>
            <Pressable style={styles.cancelButton} onPress={resetPicked} disabled={submitting}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>
            <Pressable style={[styles.confirmButton, submitting && styles.busy]} onPress={confirmSubmit} disabled={submitting}>
              {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.confirmButtonText}>Yes, submit</Text>}
            </Pressable>
          </View>
        </>
      )}

      {Platform.OS === "web" && (
        <CameraCapture
          visible={cameraOpen}
          capturedCount={assets && !isPdf(assets) ? assets.length : 0}
          processing={processingPhoto}
          onCapture={handleWebCapture}
          onClose={() => setCameraOpen(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  error: { color: "#dc2626", marginBottom: 12 },
  label: { fontSize: 14, fontWeight: "700", color: "#111827", marginBottom: 8 },
  input: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, paddingHorizontal: 14, paddingVertical: 12, justifyContent: "center" },
  readonlyText: { fontSize: 15, color: "#374151" },
  placeholderText: { fontSize: 15, color: "#9ca3af" },
  dropdown: { borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, marginTop: 4, backgroundColor: "#fff" },
  dropdownSearch: { paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, borderBottomWidth: 1, borderBottomColor: "#e5e7eb" },
  dropdownItem: { paddingHorizontal: 14, paddingVertical: 12 },
  dropdownEmpty: { padding: 14, color: "#9ca3af" },
  actions: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  actionButton: { paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#2563eb", borderRadius: 8 },
  actionText: { color: "#fff", fontWeight: "600" },
  hint: { color: "#6b7280", fontSize: 12, marginTop: 8 },
  countingRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  errorBlock: { marginTop: 16, padding: 14, borderRadius: 8, backgroundColor: "#fee2e2" },
  errorBlockText: { color: "#991b1b", fontWeight: "600" },
  pageCheckList: { gap: 6 },
  pageCheckItem: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: "#d1d5db" },
  pageCheckItemActive: { backgroundColor: "#eff6ff", borderColor: "#2563eb" },
  pageCheckItemDisabled: { opacity: 0.4 },
  pageCheckText: { fontSize: 15, color: "#111827" },
  compareRow: { flexDirection: "row", gap: 16, marginBottom: 16 },
  compareCol: { flex: 1 },
  compareLabel: { fontSize: 12, color: "#6b7280", marginBottom: 6, textAlign: "center" },
  compareImage: { width: "100%", height: 240, backgroundColor: "#f3f4f6", borderRadius: 8, marginBottom: 8 },
  pdfPlaceholder: { alignItems: "center", justifyContent: "center" },
  pdfPlaceholderText: { color: "#374151", fontWeight: "600" },
  confirmText: { fontSize: 15, color: "#111827", marginBottom: 14 },
  confirmActions: { flexDirection: "row", gap: 12 },
  cancelButton: { flex: 1, borderRadius: 8, paddingVertical: 14, alignItems: "center", backgroundColor: "#e5e7eb" },
  cancelButtonText: { color: "#374151", fontWeight: "600", fontSize: 15 },
  confirmButton: { flex: 1, borderRadius: 8, paddingVertical: 14, alignItems: "center", backgroundColor: "#2563eb" },
  confirmButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  busy: { opacity: 0.7 },
});
