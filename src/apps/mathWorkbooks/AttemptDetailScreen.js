import { useCallback, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ActivityIndicator, ScrollView, Image, Linking, Platform, useWindowDimensions } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useAuth } from "../../context/AuthContext";
import { getAttempt, scoreAttempt, scanFileUrl, previewAttemptBoxes, warpedPageUrl, runAttemptOcr, lockAttempt, unlockAttempt } from "./api";
import { totalScore, correctionPoints, computeTimePoints, computeCompletionPoints, computePerfectBonus } from "./scoring";
import BoxCanvas from "./BoxCanvas";
import GradingTable from "./GradingTable";

const APP_NAME = "Math Workbooks";
const OCR_MODES = ["universal", "numeric"];
// How often to retry claiming the checking-lock while another teacher holds
// it, so this screen frees up on its own once they finish/cancel — no
// refresh needed.
const LOCK_RETRY_MS = 4000;

const emptyForm = {
  time_taken: "", no_of_attempted_questions: "",
};

const norm = (s) => String(s ?? "").replace(/\s+/g, "").toLowerCase();

// Shared attempt view: students see their scan + result (read-only, incl. the
// per-answer breakdown once scored); teachers/admins additionally get the OCR
// grading flow (adjust boxes -> run OCR -> review/override -> score).
export default function AttemptDetailScreen({ route }) {
  const { attemptId } = route.params;
  const { roleForApp } = useAuth();
  const role = roleForApp(APP_NAME);
  const canScore = role === "teacher" || role === "admin";
  const { width } = useWindowDimensions();
  const wide = width >= 900;

  const [attempt, setAttempt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [confirmingSave, setConfirmingSave] = useState(false);

  // Checking-lock: "idle" while still finding out, "acquired" once we hold
  // it (grading UI unlocked), "denied" while another teacher holds it (a
  // ref tracks the same thing for use inside the interval/cleanup closures
  // below, since those shouldn't read a stale value of the state variable).
  const [lockState, setLockState] = useState("idle");
  const lockAcquiredRef = useRef(false);

  // Box adjustment (teacher only)
  const [boxes, setBoxes] = useState([]);
  const [pages, setPages] = useState([]);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);

  // OCR run (teacher only)
  const [metaMode, setMetaMode] = useState("universal");
  const [ansMode, setAnsMode] = useState("universal");
  const [ocrRunning, setOcrRunning] = useState(false);
  const [crops, setCrops] = useState({});
  const [gradingRows, setGradingRows] = useState([]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await getAttempt(attemptId);
      setAttempt(data);
      setForm({
        time_taken: data.time_taken ?? "",
        no_of_attempted_questions: data.no_of_attempted_questions ?? "",
      });
      if (data.attempt_boxes && data.attempt_boxes.length) {
        setBoxes(data.attempt_boxes);
        const pageNums = [...new Set(data.attempt_boxes.map((b) => b.page))].sort((a, b) => a - b);
        setPages(pageNums);
        setPage(pageNums[0] || 1);
        setPreviewLoaded(true);
      }
      if (data.metadata_ocr_mode) setMetaMode(data.metadata_ocr_mode);
      if (data.answer_ocr_mode) setAnsMode(data.answer_ocr_mode);
      if (data.grading) setGradingRows(data.grading);
    } catch (err) {
      setError(err.response?.data?.error || "Couldn't load attempt.");
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Claim the checking-lock while grading a still-pending attempt, so no
  // other teacher can open it at the same time (see attempts.routes.js's
  // activeLockHolder()). Retries every LOCK_RETRY_MS while denied, so this
  // screen unlocks itself once the other teacher finishes or their own lock
  // expires — no manual refresh needed. On leaving the screen (back
  // navigation, unmount), releases into the server's 15s grace window if we
  // were the one holding it, so an accidental back-tap is easy to undo.
  useFocusEffect(
    useCallback(() => {
      if (!canScore || !attempt || attempt.status !== "submitted") return;
      let cancelled = false;

      const tryAcquire = async () => {
        try {
          await lockAttempt(attemptId);
          if (cancelled) return;
          lockAcquiredRef.current = true;
          setLockState("acquired");
        } catch (err) {
          if (cancelled) return;
          // Fail open on anything but an explicit 409 (a network hiccup
          // shouldn't lock a teacher out of grading entirely).
          if (err.response?.status === 409) {
            lockAcquiredRef.current = false;
            setLockState("denied");
          } else {
            lockAcquiredRef.current = true;
            setLockState("acquired");
          }
        }
      };

      tryAcquire();
      const interval = setInterval(() => {
        if (!lockAcquiredRef.current) tryAcquire();
      }, LOCK_RETRY_MS);

      return () => {
        cancelled = true;
        clearInterval(interval);
        if (lockAcquiredRef.current) {
          lockAcquiredRef.current = false;
          unlockAttempt(attemptId).catch(() => {});
        }
      };
    }, [canScore, attempt?.status, attemptId])
  );

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const loadPreview = async () => {
    setPreviewLoading(true);
    setError(null);
    try {
      const { boxes: b, pages: p } = await previewAttemptBoxes(attemptId);
      setBoxes(b);
      setPages(p);
      setPage(p[0] || 1);
      setPreviewLoaded(true);
    } catch (err) {
      setError(err.response?.data?.error || "Preview failed — the scan may still need warping support for this file type.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const setGeom = (u) => setBoxes((prev) => prev.map((b) => (b.key === u.id ? { ...b, x: u.x, y: u.y, w: u.w, h: u.h } : b)));
  const setGeomMany = (list) => {
    const m = new Map(list.map((u) => [u.id, u]));
    setBoxes((prev) => prev.map((b) => (m.has(b.key) ? { ...b, x: m.get(b.key).x, y: m.get(b.key).y, w: m.get(b.key).w, h: m.get(b.key).h } : b)));
  };

  const runOcr = async () => {
    setOcrRunning(true);
    setError(null);
    try {
      const result = await runAttemptOcr(attemptId, { boxes, metadata_mode: metaMode, answer_mode: ansMode });
      // /ocr returns the bare Attempts row (no Template/Students joins) —
      // merge onto the loaded attempt so template_name/student name/
      // true_answers (only present on the joined GET) aren't lost.
      setAttempt((prev) => ({ ...prev, ...result }));
      setCrops(result.crops || {});
      setGradingRows(result.grading || []);
    } catch (err) {
      setError(err.response?.data?.error || "OCR failed.");
    } finally {
      setOcrRunning(false);
    }
  };

  const editGot = (key, got) =>
    setGradingRows((prev) => prev.map((r) => (r.key === key ? { ...r, got, correct: norm(got) === norm(r.expected) } : r)));
  const toggleCorrect = (key, correct) =>
    setGradingRows((prev) => prev.map((r) => (r.key === key ? { ...r, correct } : r)));

  const hasGraded = attempt?.grading != null;

  // "Save score" stays disabled until both fields are filled.
  const canSave = form.time_taken.trim() !== "" && `${form.no_of_attempted_questions}`.trim() !== "";

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const updated = await scoreAttempt(attemptId, {
        time_taken: form.time_taken || null,
        no_of_attempted_questions: form.no_of_attempted_questions === "" ? null : Number(form.no_of_attempted_questions),
        ...(hasGraded ? { grading: gradingRows } : {}),
      });
      // Same reason as runOcr: /score also returns the bare Attempts row.
      setAttempt((prev) => ({ ...prev, ...updated }));
    } catch (err) {
      setError(err.response?.data?.error || "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (error && !attempt) return <Text style={styles.error}>{error}</Text>;

  const score = attempt ? totalScore(attempt) : null;
  const noGroundTruth = attempt && Object.keys(attempt.true_answers || {}).length === 0;

  // Live preview from in-progress edits (before Save) — mirrors the backend
  // formula in attempts.routes.js PUT /:id/score exactly, so the number the
  // teacher sees here matches what gets stored.
  const correctCount = gradingRows.filter((r) => r.correct).length;
  const totalQuestions = attempt.template_total_no_of_questions ?? 0;
  const pointsPerQ = attempt.template_points_per_question != null ? Number(attempt.template_points_per_question) : null;
  const liveCorrection = hasGraded && pointsPerQ != null ? correctCount * pointsPerQ : null;
  const attemptedCount = form.no_of_attempted_questions === "" ? null : Number(form.no_of_attempted_questions);
  const liveTimePoints = computeTimePoints(form.time_taken, attempt.template_target_time);
  const liveCompletion = computeCompletionPoints(attemptedCount, totalQuestions);
  const livePerfect = hasGraded ? computePerfectBonus(correctCount, totalQuestions) : 0;
  const liveTotal =
    liveCorrection != null && liveTimePoints != null
      ? liveCorrection + liveTimePoints + liveCompletion + livePerfect
      : null;

  const pageBoxes = boxes.filter((b) => b.page === page);
  const canvasBoxes = pageBoxes.map((b) => ({ id: b.key, page: b.page, x: b.x, y: b.y, w: b.w, h: b.h, kind: b.kind, label: b.key }));
  const metadataBoxes = boxes.filter((b) => b.kind === "metadata");

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {error && <Text style={styles.error}>{error}</Text>}

      <Text style={styles.title}>{attempt.template_name || "Untitled workbook"}</Text>
      <Text style={styles.subtitle}>
        {[attempt.student_first_name, attempt.student_last_name].filter(Boolean).join(" ") || "Unknown student"}
        {"  ·  "}
        {new Date(attempt.submitted_at).toLocaleString()}
      </Text>

      <Text style={styles.sectionTitle}>Submitted scan</Text>
      <View style={styles.scans}>
        {(attempt.scan_files || []).map((file, i) =>
          file.kind === "image" ? (
            <Image key={i} source={{ uri: scanFileUrl(file.url) }} style={styles.scanImage} resizeMode="contain" />
          ) : (
            <Pressable key={i} style={styles.pdfLink} onPress={() => openUrl(scanFileUrl(file.url))}>
              <Text style={styles.pdfLinkText}>📄 Open PDF file {i + 1}</Text>
            </Pressable>
          )
        )}
      </View>

      {canScore && attempt.status === "submitted" && lockState !== "acquired" ? (
        lockState === "denied" ? (
          <View style={styles.lockedBox}>
            <Text style={styles.lockedBoxText}>
              This assignment is currently being checked by another teacher. It'll become available here automatically once they're done.
            </Text>
          </View>
        ) : (
          <ActivityIndicator style={{ marginTop: 20 }} />
        )
      ) : canScore ? (
        <>
          <Text style={styles.sectionTitle}>Grade with OCR</Text>
          {noGroundTruth && (
            <Text style={styles.hint}>No ground-truth answers set for this template — ask an editor to fill them in before grading.</Text>
          )}

          {!previewLoaded ? (
            <Pressable style={[styles.secondaryButton, previewLoading && styles.saveButtonBusy]} onPress={loadPreview} disabled={previewLoading}>
              {previewLoading ? <ActivityIndicator /> : <Text style={styles.secondaryButtonText}>Load scan for grading</Text>}
            </Pressable>
          ) : (
            <View style={[styles.cols, { flexDirection: wide ? "row" : "column" }]}>
              <View style={wide ? styles.leftCol : styles.fullW}>
                {pages.length > 1 && (
                  <View style={styles.pageNav}>
                    {pages.map((n) => (
                      <Pressable key={n} style={[styles.pageBtn, n === page && styles.pageBtnActive]} onPress={() => { setPage(n); setSelectedIds([]); }}>
                        <Text style={[styles.pageBtnText, n === page && styles.pageBtnTextActive]}>{n}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
                <BoxCanvas
                  imageUri={warpedPageUrl(attemptId, page)}
                  boxes={canvasBoxes}
                  mode="pan"
                  onChange={setGeom}
                  onChangeMany={setGeomMany}
                  selectedIds={selectedIds}
                  onSelectIds={setSelectedIds}
                />
                <Text style={styles.hint}>Drag a box to reposition it to this scan; drag a selected box to move a group. Tweaks apply to this attempt only.</Text>
              </View>

              <View style={wide ? styles.rightCol : styles.fullW}>
                <View style={styles.block}>
                  <Text style={styles.blockTitle}>Metadata OCR mode</Text>
                  <ModeToggle value={metaMode} onChange={setMetaMode} />
                  <Text style={[styles.blockTitle, { marginTop: 12 }]}>Answer OCR mode</Text>
                  <ModeToggle value={ansMode} onChange={setAnsMode} />
                </View>

                <Pressable style={[styles.saveButton, ocrRunning && styles.saveButtonBusy]} onPress={runOcr} disabled={ocrRunning}>
                  {ocrRunning
                    ? <ActivityIndicator color="#fff" />
                    : <Text style={styles.saveButtonText}>Run OCR</Text>}
                </Pressable>
                {ocrRunning && (
                  <Text style={styles.hint}>First universal-mode run may take a minute (downloads OCR language models).</Text>
                )}

                {hasGraded && metadataBoxes.length > 0 && (
                  <View style={styles.block}>
                    <Text style={styles.blockTitle}>Metadata readings</Text>
                    {metadataBoxes.map((b) => (
                      <Text key={b.key} style={styles.metaLine}>
                        {b.key}: <Text style={styles.metaValue}>{attempt.ocr_raw_results?.[b.key] || "(empty)"}</Text>
                      </Text>
                    ))}
                  </View>
                )}
              </View>
            </View>
          )}

          {hasGraded && (
            <View style={styles.block}>
              <Text style={styles.blockTitle}>Answers ({correctCount} / {gradingRows.length} correct)</Text>
              <GradingTable rows={gradingRows} crops={crops} readOnly={false} onEditGot={editGot} onToggleCorrect={toggleCorrect} />
            </View>
          )}

          <Text style={styles.sectionTitle}>Score this attempt</Text>
          <Text style={styles.hint}>
            Questions graded (OCR): {hasGraded ? `${gradingRows.length}` : "—"} of {totalQuestions || "—"} total
          </Text>
          <Text style={styles.hint}>
            Assignment target time: {attempt.template_target_time ?? "—"} · Points per question: {attempt.template_points_per_question ?? "—"} (set on the template)
          </Text>
          <View style={styles.formGrid}>
            <Field label="Time taken (HH:MM:SS)" value={form.time_taken} onChange={(v) => setField("time_taken", v)} />
            <Field label="Questions attempted" value={form.no_of_attempted_questions} onChange={(v) => setField("no_of_attempted_questions", v)} keyboardType="numeric" />
          </View>

          <Text style={styles.hint}>
            Time points: {liveTimePoints ?? "—"} · Completion points: {liveCompletion} · Perfect bonus: {livePerfect} · Neatness points: 0 (auto, from the formula)
          </Text>
          <Text style={styles.liveSummary}>
            Correction: {liveCorrection ?? "—"}{"   "}Final score: {liveTotal ?? "—"}
          </Text>

          {confirmingSave ? (
            <View style={styles.confirmBlock}>
              <Text style={styles.confirmBlockText}>Are you sure you want to save this score?</Text>
              <View style={styles.confirmActions}>
                <Pressable style={styles.confirmCancelBtn} onPress={() => setConfirmingSave(false)} disabled={saving}>
                  <Text style={styles.confirmCancelBtnText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.saveButton, styles.confirmYesBtn, saving && styles.saveButtonBusy]}
                  onPress={() => { setConfirmingSave(false); save(); }}
                  disabled={saving}
                >
                  {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveButtonText}>Yes, save</Text>}
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              style={[styles.saveButton, !canSave && styles.saveButtonDisabled]}
              onPress={() => setConfirmingSave(true)}
              disabled={!canSave || saving}
            >
              <Text style={styles.saveButtonText}>Save score</Text>
            </Pressable>
          )}
        </>
      ) : (
        <>
          <Text style={styles.sectionTitle}>Result</Text>
          {attempt.status === "scored" ? (
            <>
              {attempt.grading && attempt.grading.length > 0 && (
                <View style={styles.block}>
                  <GradingTable rows={attempt.grading} readOnly />
                </View>
              )}
              <View style={styles.resultBox}>
                <Text style={styles.resultTotal}>Total: {score}</Text>
                <Text style={styles.resultLine}>Correction: {correctionPoints(attempt) ?? "—"}</Text>
                <Text style={styles.resultLine}>Time taken: {attempt.time_taken ?? "—"} · Time points: {attempt.awarded_time_points}</Text>
                <Text style={styles.resultLine}>Questions attempted: {attempt.no_of_attempted_questions ?? "—"}</Text>
                <Text style={styles.resultLine}>Completion points: {attempt.awarded_completion_points}</Text>
                <Text style={styles.resultLine}>Perfect bonus: {attempt.awarded_perfect_bonus}</Text>
                <Text style={styles.resultLine}>Neatness points: {attempt.awarded_neatness_points}</Text>
              </View>
            </>
          ) : (
            <Text style={styles.mutedText}>Not yet scored by a teacher.</Text>
          )}
        </>
      )}
    </ScrollView>
  );
}

function ModeToggle({ value, onChange }) {
  return (
    <View style={styles.modeRow}>
      {OCR_MODES.map((m) => (
        <Pressable key={m} style={[styles.modeBtn, value === m && styles.modeBtnActive]} onPress={() => onChange(m)}>
          <Text style={[styles.modeBtnText, value === m && styles.modeBtnTextActive]}>{m}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function openUrl(url) {
  if (Platform.OS === "web") window.open(url, "_blank");
  else Linking.openURL(url);
}

function Field({ label, value, onChange, keyboardType }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.fieldInput}
        value={`${value}`}
        onChangeText={onChange}
        keyboardType={keyboardType}
        placeholder="—"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  error: { color: "#dc2626", marginBottom: 12 },
  title: { fontSize: 20, fontWeight: "700", color: "#111827" },
  subtitle: { fontSize: 13, color: "#6b7280", marginTop: 4, marginBottom: 20 },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: "#111827", marginBottom: 10, marginTop: 8 },
  scans: { marginBottom: 20, gap: 10 },
  scanImage: { width: "100%", height: 320, backgroundColor: "#f3f4f6", borderRadius: 8 },
  pdfLink: { backgroundColor: "#eff6ff", borderRadius: 8, padding: 12 },
  pdfLinkText: { color: "#2563eb", fontWeight: "600" },
  hint: { color: "#6b7280", fontSize: 12, marginTop: 6, marginBottom: 6 },
  cols: { gap: 20, alignItems: "flex-start", marginBottom: 10 },
  leftCol: { flex: 1.3 },
  rightCol: { flex: 1 },
  fullW: { width: "100%" },
  pageNav: { flexDirection: "row", gap: 4, marginBottom: 8 },
  pageBtn: { width: 30, height: 30, borderRadius: 6, borderWidth: 1, borderColor: "#d1d5db", alignItems: "center", justifyContent: "center" },
  pageBtnActive: { backgroundColor: "#2563eb", borderColor: "#2563eb" },
  pageBtnText: { color: "#374151", fontWeight: "600" },
  pageBtnTextActive: { color: "#fff" },
  block: { marginTop: 14 },
  blockTitle: { fontSize: 14, fontWeight: "700", marginBottom: 6, color: "#111827" },
  modeRow: { flexDirection: "row", gap: 8 },
  modeBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: "#d1d5db" },
  modeBtnActive: { backgroundColor: "#2563eb", borderColor: "#2563eb" },
  modeBtnText: { color: "#374151", fontWeight: "600", fontSize: 13, textTransform: "capitalize" },
  modeBtnTextActive: { color: "#fff" },
  metaLine: { fontSize: 13, color: "#374151", marginTop: 2 },
  metaValue: { fontWeight: "700" },
  secondaryButton: { backgroundColor: "#e5e7eb", borderRadius: 8, paddingVertical: 12, alignItems: "center", marginBottom: 10 },
  secondaryButtonText: { color: "#374151", fontWeight: "700", fontSize: 15 },
  formGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: 10, marginTop: 8 },
  field: { width: 200 },
  fieldLabel: { fontSize: 12, color: "#6b7280", marginBottom: 4 },
  fieldInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  liveSummary: { fontSize: 14, fontWeight: "700", color: "#111827", marginBottom: 12 },
  saveButton: { backgroundColor: "#2563eb", borderRadius: 8, paddingVertical: 12, alignItems: "center", marginTop: 4, marginBottom: 4 },
  saveButtonBusy: { opacity: 0.7 },
  saveButtonDisabled: { opacity: 0.5 },
  saveButtonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  confirmBlock: { backgroundColor: "#fef3c7", borderRadius: 10, padding: 14, marginTop: 4 },
  confirmBlockText: { color: "#92400e", fontWeight: "600", marginBottom: 10, fontSize: 14 },
  confirmActions: { flexDirection: "row", gap: 12 },
  confirmCancelBtn: { flex: 1, borderRadius: 8, paddingVertical: 12, alignItems: "center", backgroundColor: "#e5e7eb" },
  confirmCancelBtnText: { color: "#374151", fontWeight: "600", fontSize: 15 },
  confirmYesBtn: { flex: 1, marginTop: 0, marginBottom: 0 },
  resultBox: { backgroundColor: "#f3f4f6", borderRadius: 10, padding: 16 },
  resultTotal: { fontSize: 18, fontWeight: "700", color: "#111827", marginBottom: 8 },
  resultLine: { fontSize: 14, color: "#374151", marginTop: 2 },
  mutedText: { color: "#6b7280" },
  lockedBox: { backgroundColor: "#fef3c7", borderRadius: 10, padding: 16, marginTop: 8 },
  lockedBoxText: { color: "#92400e", fontSize: 14, lineHeight: 20 },
});
