import { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, ActivityIndicator, useWindowDimensions } from "react-native";
import BoxCanvas from "./BoxCanvas";
import { getTemplate, updateTemplate, saveAnswers, listBooks, pageImageUrl } from "./api";

const STANDARD_META = ["Written_student_name", "Written_Date", "Written_start_time", "Written_end_time"];
const metaShort = (k) => (k || "").replace(/^Written_/, "").replace(/_/g, " ") || "metadata";
const formatBook = (b) => `${b.book_id} — ${b.book_name}${b.author ? " — " + b.author : ""}`;
const formatChapter = (c) => `${c.chapter_no} — ${c.topic_name}`;

// "0015 00" -> "00:15:00" as the user types, digits only, capped at HH:MM:SS.
const formatTargetTime = (raw) => {
  const digits = raw.replace(/\D/g, "").slice(0, 6);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 6)].filter((p) => p !== "").join(":");
};

const clampGridSize = (n) => Math.max(1, Math.min(20, n));

// Flatten the DB bounding_boxes ({metadata:{}, answer_boxes:{}}) into the
// editor's working array, merging in each answer box's ground-truth answer.
function toEditorBoxes(bounding, answers, startUid) {
  const out = [];
  let uid = startUid;
  const md = bounding?.metadata || {};
  const ab = bounding?.answer_boxes || {};
  for (const [key, c] of Object.entries(md)) {
    if (c && c.x != null) out.push({ uid: `b${uid++}`, page: c.page || 1, x: c.x, y: c.y, w: c.width, h: c.height, kind: "metadata", metaKey: key, answer: "" });
  }
  for (const [key, c] of Object.entries(ab)) {
    if (c && c.x != null) out.push({ uid: `b${uid++}`, page: c.page || 1, x: c.x, y: c.y, w: c.width, h: c.height, kind: "answer", metaKey: null, answer: answers?.[key] ?? "" });
  }
  return { boxes: out, nextUid: uid };
}

export default function TemplateEditorScreen({ route, navigation }) {
  const { templateId } = route.params;
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const uidRef = useRef(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const [status, setStatus] = useState("draft");
  const [pdfLink, setPdfLink] = useState("");
  const [editorId, setEditorId] = useState(null);
  const [pdfPages, setPdfPages] = useState(1);

  const [name, setName] = useState("");
  const [bookId, setBookId] = useState(null);
  const [bookName, setBookName] = useState("");
  const [books, setBooks] = useState([]);
  const [bookQuery, setBookQuery] = useState("");
  const [bookOpen, setBookOpen] = useState(false);

  // Chapter -> Exercise -> Pages: each cascades from the one above (book ->
  // chapter -> exercise -> pages), sourced from the selected book's `content`.
  const [chapterNo, setChapterNo] = useState(null);
  const [chapterOpen, setChapterOpen] = useState(false);
  const [exerciseNo, setExerciseNo] = useState(null);
  const [exerciseOpen, setExerciseOpen] = useState(false);
  const [selectedPages, setSelectedPages] = useState([]);
  const [pagesOpen, setPagesOpen] = useState(false);

  const [targetTime, setTargetTime] = useState("");
  const [markedOutOf, setMarkedOutOf] = useState("120");
  const [confirmingPublish, setConfirmingPublish] = useState(false);

  const [boxes, setBoxes] = useState([]);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [tool, setTool] = useState("draw");
  // rows/cols are kept as raw strings (not clamped numbers) so the field can
  // be freely backspaced/retyped; clampGridSize() is applied only where the
  // value is actually used (gridGhosts, the Split button).
  const [grid, setGrid] = useState({ rows: "1", cols: "1", gap: 0.12 });
  const clipboard = useRef(null);

  useEffect(() => {
    (async () => {
      try {
        const [t, bookList] = await Promise.all([getTemplate(templateId), listBooks()]);
        setBooks(bookList);
        setStatus(t.status);
        setPdfLink(t.pdf_link);
        setEditorId(t.editor_id);
        setPdfPages(t.pdf_pages || 1);
        setName(t.name || "");
        setBookId(t.book_id ?? null);
        const matchedBook = bookList.find((b) => b.book_id === t.book_id);
        setBookName(matchedBook ? formatBook(matchedBook) : "");

        // Reconstruct the chapter/exercise/pages selection from the stored
        // topic/exercise/page_no by matching them against the book's content.
        // Falls back to "unselected" if they don't line up (e.g. legacy data
        // typed before this cascading picker existed) rather than crashing.
        const chaptersForBook = matchedBook?.content?.chapters ?? [];
        const matchedChapter = chaptersForBook.find((c) => c.topic_name === t.topic) ?? null;
        setChapterNo(matchedChapter?.chapter_no ?? null);
        const exercisesForChapter = matchedChapter?.exercises ?? [];
        const matchedExercise =
          t.exercise != null ? exercisesForChapter.find((e) => Number(e.exercise_no) === Number(t.exercise)) ?? null : null;
        setExerciseNo(matchedExercise?.exercise_no ?? null);
        const pagesForExercise = matchedExercise?.pages ?? [];
        const storedPages = Array.isArray(t.page_no) ? t.page_no : [];
        setSelectedPages(storedPages.filter((p) => pagesForExercise.includes(p)));

        setTargetTime(t.target_time || "");
        setMarkedOutOf(t.marked_out_of != null ? `${Number(t.marked_out_of)}` : "120");
        const { boxes: eb, nextUid } = toEditorBoxes(t.bounding_boxes, t.answers, 0);
        uidRef.current = nextUid;
        setBoxes(eb);
      } catch (err) {
        setError(err.response?.data?.error || "Couldn't load the template.");
      } finally {
        setLoading(false);
      }
    })();
  }, [templateId]);

  // ans_N ordering across all answer boxes (positional, recomputed live).
  const answerIndex = useMemo(() => {
    const map = {}; let i = 0;
    boxes.forEach((b) => { if (b.kind === "answer") { i += 1; map[b.uid] = i; } });
    return map;
  }, [boxes]);

  // total_no_of_questions is never typed — it's always the current count of
  // answer boxes drawn, so it can't drift out of sync with the actual layout.
  const totalQuestions = useMemo(() => boxes.filter((b) => b.kind === "answer").length, [boxes]);

  // points_per_question is never typed either — every question is worth an
  // equal share of a 100-point correction score.
  const pointsPerQuestion = totalQuestions > 0 ? 100 / totalQuestions : null;

  const labelFor = (b) =>
    b.kind === "answer" ? `ans_${answerIndex[b.uid]}` : b.kind === "metadata" ? metaShort(b.metaKey) : "?";

  const pageBoxes = boxes.filter((b) => b.page === page);
  const canvasBoxes = pageBoxes.map((b) => ({
    id: b.uid, page: b.page, x: b.x, y: b.y, w: b.w, h: b.h,
    kind: b.kind || "unclassified", label: labelFor(b),
  }));
  const selectedBoxes = boxes.filter((b) => selectedIds.includes(b.uid));
  const singleSel = selectedBoxes.length === 1 ? selectedBoxes[0] : null;

  // ── box mutations ──
  const newUid = () => `b${uidRef.current++}`;
  const createBox = (rect) => {
    const uid = newUid();
    setBoxes((p) => [...p, { uid, page, ...rect, kind: null, metaKey: null, answer: "" }]);
    setSelectedIds([uid]);
  };
  const setGeom = (u) => setBoxes((p) => p.map((b) => (b.uid === u.id ? { ...b, x: u.x, y: u.y, w: u.w, h: u.h } : b)));
  const setGeomMany = (list) => {
    const m = new Map(list.map((u) => [u.id, u]));
    setBoxes((p) => p.map((b) => (m.has(b.uid) ? { ...b, x: m.get(b.uid).x, y: m.get(b.uid).y, w: m.get(b.uid).w, h: m.get(b.uid).h } : b)));
  };
  const patchBox = (uid, patch) => setBoxes((p) => p.map((b) => (b.uid === uid ? { ...b, ...patch } : b)));
  const deleteSelected = () => { setBoxes((p) => p.filter((b) => !selectedIds.includes(b.uid))); setSelectedIds([]); };
  const copySelected = () => { if (selectedBoxes.length) clipboard.current = selectedBoxes.map((b) => ({ ...b })); };
  const pasteClipboard = () => {
    const clip = clipboard.current;
    if (!clip?.length) return;
    const created = clip.map((c) => ({ ...c, uid: newUid(), page, x: Math.min(1 - c.w, c.x + 0.02), y: Math.min(1 - c.h, c.y + 0.02) }));
    setBoxes((p) => [...p, ...created]);
    setSelectedIds(created.map((b) => b.uid));
  };

  // ── grid split (anchor on single selected box) ──
  const gridRows = clampGridSize(Number(grid.rows) || 1);
  const gridCols = clampGridSize(Number(grid.cols) || 1);
  const gridGhosts = useMemo(() => {
    if (!singleSel || singleSel.page !== page) return [];
    const rows = gridRows, cols = gridCols, gap = grid.gap;
    if (rows <= 1 && cols <= 1) return [];
    const cw = singleSel.w / cols, ch = singleSel.h / rows;
    const gx = gap * cw, gy = gap * ch;
    const cells = [];
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      cells.push({ x: singleSel.x + j * cw + gx / 2, y: singleSel.y + i * ch + gy / 2, w: cw - gx, h: ch - gy });
    }
    return cells;
  }, [singleSel, gridRows, gridCols, grid.gap, page]);

  // Grid-split produces auto-numbered ANSWER boxes (ans_1, ans_2, …) — the common
  // case (splitting an answer column). Metadata fields are unique, so they aren't
  // gridded; reclassify individual boxes afterward if needed.
  const makeGrid = () => {
    if (!gridGhosts.length || !singleSel) return;
    const created = gridGhosts.map((c) => ({ uid: newUid(), page: singleSel.page, ...c, kind: "answer", metaKey: null, answer: "" }));
    setBoxes((p) => [...p.filter((b) => b.uid !== singleSel.uid), ...created]);
    setSelectedIds(created.map((b) => b.uid));
    // Reset back to 1×1 so the next split starts fresh rather than repeating
    // whatever grid size was just used.
    setGrid((g) => ({ ...g, rows: "1", cols: "1" }));
  };

  // web keyboard shortcuts
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onKey = (e) => {
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target?.tagName)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key === "c") copySelected();
      else if (mod && e.key === "v") { e.preventDefault(); pasteClipboard(); }
      else if (e.key === "Delete" || e.key === "Backspace") { if (selectedIds.length) deleteSelected(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const filteredBooks = books.filter((b) => b.book_name.toLowerCase().includes(bookQuery.trim().toLowerCase()));

  // Cascading chapter -> exercise -> pages, sourced from the selected book's
  // `content`. Reselecting a dropdown blanks everything below it.
  const selectedBook = books.find((b) => b.book_id === bookId) || null;
  const chapters = selectedBook?.content?.chapters ?? [];
  const selectedChapter = chapters.find((c) => c.chapter_no === chapterNo) || null;
  const exercisesForChapter = selectedChapter?.exercises ?? [];
  const selectedExercise = exercisesForChapter.find((e) => e.exercise_no === exerciseNo) || null;
  const availablePages = selectedExercise?.pages ?? [];

  const selectBook = (b) => {
    setBookId(b.book_id); setBookName(formatBook(b)); setBookOpen(false); setBookQuery("");
    setChapterNo(null); setExerciseNo(null); setSelectedPages([]);
  };
  const selectChapter = (c) => {
    setChapterNo(c.chapter_no); setChapterOpen(false);
    setExerciseNo(null); setSelectedPages([]);
  };
  const selectExercise = (e) => {
    setExerciseNo(e.exercise_no); setExerciseOpen(false);
    setSelectedPages([]);
  };
  const togglePage = (p) => {
    setSelectedPages((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p].sort((a, b) => a - b)));
  };

  // ── save ──
  function buildBoundingBoxes() {
    const metadata = {}, answer_boxes = {}, answer_content = {};
    let ai = 0;
    for (const b of boxes) {
      const coords = { page: b.page, x: b.x, y: b.y, width: b.w, height: b.h };
      if (b.kind === "metadata" && b.metaKey) metadata[b.metaKey] = coords;
      else if (b.kind === "answer") { ai += 1; const key = `ans_${ai}`; answer_boxes[key] = coords; if (b.answer) answer_content[key] = b.answer; }
    }
    return { bounding_boxes: { metadata, answer_boxes }, answer_content };
  }

  // Everything the cascading picker + manual fields need before publishing.
  const timeComplete = targetTime.replace(/\D/g, "").length === 6;
  const missingFields = [
    !name.trim() && "Name",
    !pdfPages && "Page count (couldn't read the PDF)",
    !bookId && "Book",
    !selectedChapter && "Chapter",
    !selectedExercise && "Exercise",
    !selectedPages.length && "Page no.(s)",
    !timeComplete && "Target time",
    !markedOutOf.trim() && "Marked out of",
  ].filter(Boolean);
  const canPublish = missingFields.length === 0;

  async function save(publish) {
    setError(null);
    if (publish && missingFields.length) {
      setError(`Fill in these fields to publish: ${missingFields.join(", ")}.`);
      return;
    }
    setSaving(true);
    try {
      const { bounding_boxes, answer_content } = buildBoundingBoxes();
      await updateTemplate(templateId, {
        name, page_count: pdfPages, book_id: bookId, bounding_boxes,
        status: publish ? "published" : "draft",
        topic: selectedChapter ? selectedChapter.topic_name : null,
        exercise: selectedExercise ? Number(selectedExercise.exercise_no) : null,
        page_no: selectedPages.length ? selectedPages : null,
        target_time: targetTime.trim() === "" ? null : targetTime,
        points_per_question: pointsPerQuestion,
        total_no_of_questions: totalQuestions,
        marked_out_of: markedOutOf === "" ? null : Number(markedOutOf),
      });
      await saveAnswers(templateId, answer_content);
      navigation.goBack();
    } catch (err) {
      setError(err.response?.data?.error || "Save failed.");
      setSaving(false);
    }
  }

  if (loading) return <View style={styles.centered}><ActivityIndicator /></View>;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.metaRow}>
        <View style={styles.metaItem}><Text style={styles.metaLabel}>Template ID</Text><Text style={styles.metaValue}>#{templateId}</Text></View>
        <View style={styles.metaItem}><Text style={styles.metaLabel}>Status</Text>
          <View style={[styles.pill, status === "published" ? styles.pubPill : styles.draftPill]}>
            <Text style={[styles.pillText, status === "published" ? styles.pubText : styles.draftText]}>{status}</Text>
          </View>
        </View>
        <View style={styles.metaItem}><Text style={styles.metaLabel}>Prepared by (uuid)</Text><Text style={styles.metaValue}>{editorId}</Text></View>
        <View style={styles.metaItem}><Text style={styles.metaLabel}>Page count</Text><Text style={styles.metaValue}>{pdfPages ?? "—"}</Text></View>
      </View>

      {/* ── Canvas ── */}
      <View style={styles.toolbar}>
        <Pressable style={[styles.toolBtn, tool === "draw" && styles.toolBtnActive]} onPress={() => setTool("draw")}>
          <Text style={[styles.toolBtnText, tool === "draw" && styles.toolBtnTextActive]}>✛ Draw</Text>
        </Pressable>
        <Pressable style={[styles.toolBtn, tool === "pan" && styles.toolBtnActive]} onPress={() => setTool("pan")}>
          <Text style={[styles.toolBtnText, tool === "pan" && styles.toolBtnTextActive]}>✋ Pan / Select</Text>
        </Pressable>
        {pdfPages > 1 && (
          <View style={styles.pageNav}>
            {Array.from({ length: pdfPages }, (_, i) => i + 1).map((n) => (
              <Pressable key={n} style={[styles.pageBtn, n === page && styles.pageBtnActive]} onPress={() => { setPage(n); setSelectedIds([]); }}>
                <Text style={[styles.pageBtnText, n === page && styles.pageBtnTextActive]}>{n}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      <Text style={styles.hint}>
        {tool === "draw" ? "Draw: drag empty space for a new box, drag a box to move, drag a corner to resize."
          : "Pan: drag empty space to lasso-select, drag a selected box to move the group."}
      </Text>

      <View style={[styles.cols, { flexDirection: wide ? "row" : "column" }]}>
        {/* LEFT: the page + boxes */}
        <View style={wide ? styles.leftCol : styles.fullW}>
          <BoxCanvas
            imageUri={pageImageUrl(templateId, page)}
            boxes={canvasBoxes}
            mode={tool}
            onCreate={tool === "draw" ? createBox : undefined}
            onChange={setGeom}
            onChangeMany={setGeomMany}
            selectedIds={selectedIds}
            onSelectIds={setSelectedIds}
            ghostBoxes={gridGhosts}
          />
        </View>

        {/* RIGHT: all the controls */}
        <View style={wide ? styles.rightCol : styles.fullW}>
      {/* ── Box actions ── */}
      <View style={styles.actionsRow}>
        <Pressable style={styles.smallBtn} onPress={copySelected} disabled={!selectedBoxes.length}><Text style={styles.smallBtnText}>Copy</Text></Pressable>
        <Pressable style={styles.smallBtn} onPress={pasteClipboard}><Text style={styles.smallBtnText}>Paste</Text></Pressable>
        <Pressable style={styles.smallBtnDanger} onPress={deleteSelected} disabled={!selectedBoxes.length}><Text style={styles.smallBtnDangerText}>Delete</Text></Pressable>
      </View>

      {/* ── Grid ── */}
      <View style={styles.block}>
        <Text style={styles.blockTitle}>Grid tool</Text>
        <Text style={styles.muted}>Select one box as the anchor, then split it into a grid of numbered answer boxes (ans_1, ans_2…).</Text>
        <View style={styles.gridInputs}>
          {["rows", "cols"].map((k) => (
            <View key={k} style={styles.gridField}>
              <Text style={styles.gridLabel}>{k}</Text>
              <TextInput style={styles.gridInput} keyboardType="number-pad" value={grid[k]}
                onChangeText={(v) => setGrid({ ...grid, [k]: v.replace(/[^0-9]/g, "").slice(0, 2) })} />
            </View>
          ))}
          <Pressable style={[styles.smallBtn, !singleSel && styles.disabled]} onPress={makeGrid} disabled={!singleSel}>
            <Text style={styles.smallBtnText}>Split {gridRows}×{gridCols}</Text>
          </Pressable>
        </View>
      </View>

      {/* ── Classify the selected box ── */}
      <View style={styles.block}>
        <Text style={styles.blockTitle}>Selected box</Text>
        {!singleSel ? (
          <Text style={styles.muted}>Select a single box to classify it.</Text>
        ) : (
          <>
            <View style={styles.kindRow}>
              <Pressable style={[styles.kindBtn, singleSel.kind === "metadata" && styles.kindMeta]} onPress={() => patchBox(singleSel.uid, { kind: "metadata" })}>
                <Text style={[styles.kindBtnText, singleSel.kind === "metadata" && styles.kindActiveText]}>Metadata</Text>
              </Pressable>
              <Pressable style={[styles.kindBtn, singleSel.kind === "answer" && styles.kindAns]} onPress={() => patchBox(singleSel.uid, { kind: "answer", metaKey: null })}>
                <Text style={[styles.kindBtnText, singleSel.kind === "answer" && styles.kindActiveText]}>Answer</Text>
              </Pressable>
            </View>

            {singleSel.kind === "metadata" && (
              <View style={styles.metaKeys}>
                <Text style={styles.muted}>Which field?</Text>
                <View style={styles.metaKeyWrap}>
                  {STANDARD_META.map((k) => (
                    <Pressable key={k} style={[styles.metaChip, singleSel.metaKey === k && styles.metaChipActive]} onPress={() => patchBox(singleSel.uid, { metaKey: k })}>
                      <Text style={[styles.metaChipText, singleSel.metaKey === k && styles.metaChipTextActive]}>{metaShort(k)}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput style={styles.input} placeholder="or a custom key (e.g. Written_class)"
                  value={STANDARD_META.includes(singleSel.metaKey) ? "" : (singleSel.metaKey || "")}
                  onChangeText={(v) => patchBox(singleSel.uid, { metaKey: v })} autoCapitalize="none" />
              </View>
            )}

            {singleSel.kind === "answer" && (
              <View>
                <Text style={styles.muted}>Key: <Text style={styles.mono}>ans_{answerIndex[singleSel.uid]}</Text> (auto)</Text>
                <TextInput style={styles.input} placeholder="ground-truth answer" value={singleSel.answer}
                  onChangeText={(v) => patchBox(singleSel.uid, { answer: v })} />
              </View>
            )}
          </>
        )}
      </View>

      {/* ── Boxes on this page ── */}
      <View style={styles.block}>
        <Text style={styles.blockTitle}>Boxes on page {page} ({pageBoxes.length})</Text>
        {pageBoxes.map((b) => (
          <Pressable key={b.uid} style={[styles.boxRow, selectedIds.includes(b.uid) && styles.boxRowActive]} onPress={() => setSelectedIds([b.uid])}>
            <Text style={styles.boxRowLabel}>{labelFor(b)}</Text>
            <Text style={[styles.boxRowKind, { color: b.kind === "metadata" ? "#7c3aed" : b.kind === "answer" ? "#2563eb" : "#9ca3af" }]}>
              {b.kind || "unclassified"}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* ── Template fields ── */}
      <View style={styles.block}>
        <Text style={styles.blockTitle}>Template details</Text>
        <Text style={styles.label}>Name *</Text>
        <TextInput style={styles.input} placeholder="Template name" value={name} onChangeText={setName} />
        <Text style={styles.label}>Book *</Text>
        <Pressable style={styles.input} onPress={() => setBookOpen((o) => !o)}>
          <Text style={bookName ? styles.readonlyText : styles.placeholderText}>{bookName || "Select a book..."}</Text>
        </Pressable>
        {bookOpen && (
          <View style={styles.dropdown}>
            <TextInput style={styles.dropdownSearch} placeholder="Search books..." value={bookQuery} onChangeText={setBookQuery} autoFocus autoCapitalize="none" />
            {filteredBooks.map((b) => (
              <Pressable key={b.book_id} style={styles.dropdownItem} onPress={() => selectBook(b)}>
                <Text>{formatBook(b)}</Text>
              </Pressable>
            ))}
            {filteredBooks.length === 0 && <Text style={styles.dropdownEmpty}>No books match.</Text>}
          </View>
        )}

        <Text style={styles.label}>Chapter *</Text>
        <Pressable
          style={[styles.input, !bookId && styles.disabledInput]}
          onPress={() => bookId && setChapterOpen((o) => !o)}
          disabled={!bookId}
        >
          <Text style={selectedChapter ? styles.readonlyText : styles.placeholderText}>
            {selectedChapter ? formatChapter(selectedChapter) : bookId ? "Select a chapter..." : "Select a book first"}
          </Text>
        </Pressable>
        {chapterOpen && (
          <View style={styles.dropdown}>
            {chapters.map((c) => (
              <Pressable key={c.chapter_no} style={styles.dropdownItem} onPress={() => selectChapter(c)}>
                <Text>{formatChapter(c)}</Text>
              </Pressable>
            ))}
            {chapters.length === 0 && <Text style={styles.dropdownEmpty}>This book has no chapters yet.</Text>}
          </View>
        )}

        <View style={styles.fieldRow}>
          <View style={styles.fieldHalf}>
            <Text style={styles.label}>Exercise *</Text>
            <Pressable
              style={[styles.input, !selectedChapter && styles.disabledInput]}
              onPress={() => selectedChapter && setExerciseOpen((o) => !o)}
              disabled={!selectedChapter}
            >
              <Text style={selectedExercise ? styles.readonlyText : styles.placeholderText}>
                {selectedExercise ? selectedExercise.exercise_no : selectedChapter ? "Select an exercise..." : "Select a chapter first"}
              </Text>
            </Pressable>
            {exerciseOpen && (
              <View style={styles.dropdown}>
                {exercisesForChapter.map((e) => (
                  <Pressable key={e.exercise_no} style={styles.dropdownItem} onPress={() => selectExercise(e)}>
                    <Text>{e.exercise_no}</Text>
                  </Pressable>
                ))}
                {exercisesForChapter.length === 0 && <Text style={styles.dropdownEmpty}>This chapter has no exercises yet.</Text>}
              </View>
            )}
          </View>
          <View style={styles.fieldHalf}>
            <Text style={styles.label}>Page no.(s) *</Text>
            <Pressable
              style={[styles.input, !selectedExercise && styles.disabledInput]}
              onPress={() => selectedExercise && setPagesOpen((o) => !o)}
              disabled={!selectedExercise}
            >
              <Text style={selectedPages.length ? styles.readonlyText : styles.placeholderText}>
                {selectedPages.length ? selectedPages.join(", ") : selectedExercise ? "Select pages..." : "Select an exercise first"}
              </Text>
            </Pressable>
            {pagesOpen && (
              <View style={styles.dropdown}>
                {availablePages.map((p) => (
                  <Pressable key={p} style={styles.dropdownItem} onPress={() => togglePage(p)}>
                    <Text>{selectedPages.includes(p) ? "☑" : "☐"}  {p}</Text>
                  </Pressable>
                ))}
                {availablePages.length === 0 && <Text style={styles.dropdownEmpty}>This exercise has no pages listed.</Text>}
                <Pressable style={styles.dropdownDone} onPress={() => setPagesOpen(false)}>
                  <Text style={styles.dropdownDoneText}>Done</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>

        <View style={styles.fieldRow}>
          <View style={styles.fieldHalf}>
            <Text style={styles.label}>Target time (HH:MM:SS) *</Text>
            <TextInput style={styles.input} placeholder="00:15:00" keyboardType="number-pad" value={targetTime}
              onChangeText={(v) => setTargetTime(formatTargetTime(v))} />
          </View>
          <View style={styles.fieldHalf}>
            <Text style={styles.label}>Marked out of</Text>
            <TextInput style={styles.input} placeholder="120" keyboardType="decimal-pad" value={markedOutOf} onChangeText={setMarkedOutOf} />
          </View>
        </View>

        <Text style={styles.label}>Points per question</Text>
        <View style={styles.input}>
          <Text style={styles.readonlyText}>
            {pointsPerQuestion != null ? `${pointsPerQuestion.toFixed(3)} (auto — 100 ÷ total questions)` : "— (draw answer boxes first)"}
          </Text>
        </View>

        <Text style={styles.label}>Total no. of questions</Text>
        <View style={styles.input}>
          <Text style={styles.readonlyText}>{totalQuestions} (auto — one per answer box drawn)</Text>
        </View>
      </View>

      {error && <Text style={styles.error}>{error}</Text>}

      {confirmingPublish ? (
        <View style={styles.confirmBlock}>
          <Text style={styles.confirmText}>Are you sure you want to publish this template?</Text>
          <View style={styles.saveRow}>
            <Pressable style={[styles.btn, styles.draftBtn]} onPress={() => setConfirmingPublish(false)} disabled={saving}>
              <Text style={styles.draftBtnText}>Cancel</Text>
            </Pressable>
            <Pressable style={[styles.btn, styles.pubBtn]} onPress={() => { setConfirmingPublish(false); save(true); }} disabled={saving}>
              <Text style={styles.pubBtnText}>{saving ? "…" : "Yes, publish"}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.saveRow}>
          <Pressable style={[styles.btn, styles.draftBtn]} onPress={() => save(false)} disabled={saving}>
            <Text style={styles.draftBtnText}>{saving ? "…" : "Save"}</Text>
          </Pressable>
          <Pressable style={[styles.btn, styles.pubBtn, !canPublish && styles.disabled]} onPress={() => setConfirmingPublish(true)} disabled={saving || !canPublish}>
            <Text style={styles.pubBtnText}>Save and publish</Text>
          </Pressable>
        </View>
      )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 48 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  cols: { gap: 20, alignItems: "flex-start" },
  leftCol: { flex: 1.3 },
  rightCol: { flex: 1 },
  fullW: { width: "100%" },
  metaRow: { flexDirection: "row", gap: 20, marginBottom: 12, flexWrap: "wrap" },
  metaItem: { gap: 4 },
  metaLabel: { fontSize: 11, color: "#9ca3af", textTransform: "uppercase", letterSpacing: 0.5 },
  metaValue: { fontSize: 15, fontWeight: "600", color: "#111827" },
  pill: { alignSelf: "flex-start", borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  draftPill: { backgroundColor: "#fef3c7" }, pubPill: { backgroundColor: "#dcfce7" },
  pillText: { fontSize: 11, fontWeight: "600", textTransform: "capitalize" },
  draftText: { color: "#92400e" }, pubText: { color: "#166534" },
  toolbar: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" },
  toolBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: "#d1d5db" },
  toolBtnActive: { backgroundColor: "#2563eb", borderColor: "#2563eb" },
  toolBtnText: { color: "#374151", fontWeight: "600", fontSize: 13 },
  toolBtnTextActive: { color: "#fff" },
  pageNav: { flexDirection: "row", gap: 4, marginLeft: "auto" },
  pageBtn: { width: 30, height: 30, borderRadius: 6, borderWidth: 1, borderColor: "#d1d5db", alignItems: "center", justifyContent: "center" },
  pageBtnActive: { backgroundColor: "#2563eb", borderColor: "#2563eb" },
  pageBtnText: { color: "#374151", fontWeight: "600" }, pageBtnTextActive: { color: "#fff" },
  hint: { color: "#6b7280", fontSize: 12, marginBottom: 8 },
  actionsRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: "#e5e7eb" },
  smallBtnText: { color: "#374151", fontWeight: "600", fontSize: 13 },
  smallBtnDanger: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: "#fee2e2" },
  smallBtnDangerText: { color: "#dc2626", fontWeight: "600", fontSize: 13 },
  disabled: { opacity: 0.5 },
  block: { marginTop: 18, borderTopWidth: 1, borderTopColor: "#f0f0f0", paddingTop: 14 },
  blockTitle: { fontSize: 14, fontWeight: "700", marginBottom: 6, color: "#111827" },
  muted: { color: "#6b7280", fontSize: 13, marginBottom: 6 },
  mono: { fontFamily: "monospace", fontWeight: "700" },
  gridInputs: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  gridField: { gap: 2 },
  gridLabel: { fontSize: 11, color: "#6b7280", textTransform: "capitalize" },
  gridInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 6, paddingHorizontal: 10, paddingVertical: 6, width: 60, fontSize: 15 },
  kindRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  kindBtn: { flex: 1, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: "#d1d5db", alignItems: "center" },
  kindMeta: { backgroundColor: "#7c3aed", borderColor: "#7c3aed" },
  kindAns: { backgroundColor: "#2563eb", borderColor: "#2563eb" },
  kindBtnText: { fontWeight: "600", color: "#374151" }, kindActiveText: { color: "#fff" },
  metaKeys: { marginTop: 4 },
  metaKeyWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 },
  metaChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: "#d1d5db" },
  metaChipActive: { backgroundColor: "#ede9fe", borderColor: "#7c3aed" },
  metaChipText: { fontSize: 12, color: "#374151", textTransform: "capitalize" },
  metaChipTextActive: { color: "#6d28d9", fontWeight: "700" },
  boxRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8, paddingHorizontal: 10, borderRadius: 6, marginBottom: 4, backgroundColor: "#f9fafb" },
  boxRowActive: { backgroundColor: "#eff6ff", borderWidth: 1, borderColor: "#bfdbfe" },
  boxRowLabel: { fontWeight: "600", color: "#111827" },
  boxRowKind: { fontSize: 12, fontWeight: "600", textTransform: "capitalize" },
  label: { fontSize: 13, fontWeight: "600", color: "#374151", marginTop: 12, marginBottom: 6 },
  fieldRow: { flexDirection: "row", gap: 12 },
  fieldHalf: { flex: 1 },
  input: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, justifyContent: "center" },
  readonlyText: { fontSize: 15, color: "#374151" }, placeholderText: { fontSize: 15, color: "#9ca3af" },
  disabledInput: { backgroundColor: "#f3f4f6", opacity: 0.6 },
  dropdown: { borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, marginTop: 4, backgroundColor: "#fff" },
  dropdownSearch: { paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, borderBottomWidth: 1, borderBottomColor: "#e5e7eb" },
  dropdownItem: { paddingHorizontal: 14, paddingVertical: 12 },
  dropdownEmpty: { padding: 14, color: "#9ca3af" },
  dropdownDone: { paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: "#e5e7eb", alignItems: "center" },
  dropdownDoneText: { color: "#2563eb", fontWeight: "600" },
  error: { color: "#dc2626", marginTop: 16, fontSize: 14 },
  saveRow: { flexDirection: "row", gap: 12, marginTop: 20 },
  btn: { flex: 1, borderRadius: 8, paddingVertical: 14, alignItems: "center" },
  draftBtn: { backgroundColor: "#e5e7eb" }, draftBtnText: { color: "#374151", fontWeight: "600", fontSize: 15 },
  pubBtn: { backgroundColor: "#2563eb" }, pubBtnText: { color: "#fff", fontWeight: "600", fontSize: 15 },
  confirmBlock: { marginTop: 20, padding: 14, borderRadius: 8, backgroundColor: "#fef3c7" },
  confirmText: { color: "#92400e", fontWeight: "600", marginBottom: 10, fontSize: 14 },
});
