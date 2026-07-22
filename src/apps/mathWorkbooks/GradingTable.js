import { View, Text, TextInput, Pressable, Image, StyleSheet } from "react-native";

// Expected/got/verdict table — shared by the teacher's editable OCR review
// and the student's read-only result view. `crops` is a {key: dataUri} map;
// omit it (student view) to hide the scan-crop column, since crops are never
// persisted server-side.
export default function GradingTable({ rows, crops, readOnly = true, onEditGot, onToggleCorrect }) {
  if (!rows || rows.length === 0) {
    return <Text style={styles.empty}>No graded answers.</Text>;
  }

  return (
    <View style={styles.table}>
      <View style={[styles.row, styles.headerRow]}>
        <Text style={[styles.cell, styles.headerText, styles.keyCol]}>Key</Text>
        {crops !== undefined && <Text style={[styles.cell, styles.headerText, styles.cropCol]}>Scan</Text>}
        <Text style={[styles.cell, styles.headerText, styles.textCol]}>Expected</Text>
        <Text style={[styles.cell, styles.headerText, styles.textCol]}>{readOnly ? "Your answer" : "Student wrote"}</Text>
        <Text style={[styles.cell, styles.headerText, styles.verdictCol]}>Verdict</Text>
      </View>

      {rows.map((r) => (
        <View key={r.key} style={[styles.row, r.correct ? styles.rowCorrect : styles.rowWrong]}>
          <Text style={[styles.cell, styles.keyCol, styles.mono]}>{r.key}</Text>
          {crops !== undefined && (
            <View style={[styles.cell, styles.cropCol]}>
              {crops?.[r.key]
                ? <Image source={{ uri: crops[r.key] }} style={styles.cropImage} resizeMode="contain" />
                : <Text style={styles.muted}>—</Text>}
            </View>
          )}
          <Text style={[styles.cell, styles.textCol]}>{r.expected}</Text>
          <View style={[styles.cell, styles.textCol]}>
            {readOnly ? (
              <Text>{r.got || <Text style={styles.muted}>(empty)</Text>}</Text>
            ) : (
              <TextInput
                style={styles.gotInput}
                value={r.got}
                placeholder="(empty)"
                onChangeText={(v) => onEditGot?.(r.key, v)}
              />
            )}
          </View>
          <View style={[styles.cell, styles.verdictCol]}>
            {readOnly ? (
              <Text style={r.correct ? styles.verdictOk : styles.verdictNo}>
                {r.correct ? "✓ Correct" : "✗ Incorrect"}
              </Text>
            ) : (
              <Pressable onPress={() => onToggleCorrect?.(r.key, !r.correct)}>
                <Text style={r.correct ? styles.verdictOk : styles.verdictNo}>
                  {r.correct ? "✓ Correct" : "✗ Incorrect"}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  table: { borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, overflow: "hidden" },
  row: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: "#e5e7eb", alignItems: "center" },
  headerRow: { backgroundColor: "#f3f4f6" },
  headerText: { fontWeight: "700", fontSize: 12, color: "#374151" },
  cell: { padding: 8, justifyContent: "center" },
  keyCol: { width: 90 },
  cropCol: { width: 90, height: 44 },
  textCol: { flex: 1, minWidth: 90 },
  verdictCol: { width: 110 },
  mono: { fontFamily: "monospace", fontSize: 12 },
  muted: { color: "#9ca3af" },
  empty: { color: "#6b7280" },
  rowCorrect: { backgroundColor: "#f0fdf4" },
  rowWrong: { backgroundColor: "#fef2f2" },
  cropImage: { width: "100%", height: 36 },
  gotInput: { borderWidth: 1, borderColor: "#ccc", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, fontSize: 13 },
  verdictOk: { color: "#166534", fontWeight: "700", fontSize: 12 },
  verdictNo: { color: "#991b1b", fontWeight: "700", fontSize: 12 },
});
