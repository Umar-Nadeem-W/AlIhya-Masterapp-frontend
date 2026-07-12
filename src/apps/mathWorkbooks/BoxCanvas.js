import { useMemo, useRef, useState } from "react";
import { View, Text, Image, PanResponder, StyleSheet } from "react-native";

const MIN = 0.01;        // min box size (fraction)
const HANDLE_HIT = 22;   // px radius to grab a resize corner
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const KIND_COLORS = {
  metadata: "#7c3aed",   // purple
  answer: "#2563eb",     // blue
  unclassified: "#9ca3af",
};

/**
 * Interactive bounding-box canvas over a page image. Boxes use fractional
 * coords {id, page, x, y, w, h, kind?, label?}. Cross-platform via PanResponder.
 *
 * mode "draw": drag empty → new box; drag box → move; drag corner → resize.
 * mode "pan":  drag empty → lasso-select; drag a selected box → move the group.
 */
export default function BoxCanvas({
  imageUri, boxes, mode = "draw",
  onCreate, onChange, onChangeMany,
  selectedIds = [], onSelectIds, ghostBoxes = [],
}) {
  const [size, setSize] = useState({ w: 0, h: 0 });   // container px size
  const [aspect, setAspect] = useState(0.72);          // page aspect (w/h)
  const [live, setLive] = useState(null);              // live draw rect / marquee

  // Latest props/state for the (once-created) PanResponder to read.
  const ref = useRef({});
  ref.current = { boxes, mode, selectedIds, size, onCreate, onChange, onChangeMany, onSelectIds };
  const drag = useRef(null);
  const liveRef = useRef(null);
  const setLiveBoth = (v) => { liveRef.current = v; setLive(v); };

  const hitCorner = (b, px, py, W, H) => {
    const corners = {
      nw: [b.x * W, b.y * H], ne: [(b.x + b.w) * W, b.y * H],
      sw: [b.x * W, (b.y + b.h) * H], se: [(b.x + b.w) * W, (b.y + b.h) * H],
    };
    for (const [k, [cx, cy]] of Object.entries(corners)) {
      if (Math.abs(px - cx) < HANDLE_HIT && Math.abs(py - cy) < HANDLE_HIT) return k;
    }
    return null;
  };
  const inside = (b, px, py, W, H) =>
    px >= b.x * W && px <= (b.x + b.w) * W && py >= b.y * H && py <= (b.y + b.h) * H;

  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,

    onPanResponderGrant: (e) => {
      const s = ref.current;
      const { w: W, h: H } = s.size;
      if (!W || !H) return;
      const px = e.nativeEvent.locationX, py = e.nativeEvent.locationY;

      // Resize handle of the single selected box (draw mode only).
      if (s.mode === "draw" && s.selectedIds.length === 1) {
        const b = s.boxes.find((x) => x.id === s.selectedIds[0]);
        const corner = b && hitCorner(b, px, py, W, H);
        if (corner) { drag.current = { type: "resize", corner, orig: { ...b } }; return; }
      }

      const hit = [...s.boxes].reverse().find((b) => inside(b, px, py, W, H));

      if (s.mode === "pan") {
        if (hit) {
          const ids = s.selectedIds.includes(hit.id) ? s.selectedIds : [hit.id];
          if (!s.selectedIds.includes(hit.id)) s.onSelectIds?.([hit.id]);
          drag.current = { type: "group", orig: s.boxes.filter((b) => ids.includes(b.id)).map((b) => ({ ...b })) };
        } else {
          drag.current = { type: "marquee", startX: px / W, startY: py / H };
          setLiveBoth({ kind: "marquee", x: px / W, y: py / H, w: 0, h: 0 });
        }
      } else { // draw
        if (hit) { s.onSelectIds?.([hit.id]); drag.current = { type: "move", orig: { ...hit } }; }
        else { s.onSelectIds?.([]); drag.current = { type: "draw", startX: px / W, startY: py / H };
          setLiveBoth({ kind: "draw", x: px / W, y: py / H, w: 0, h: 0 }); }
      }
    },

    onPanResponderMove: (e, g) => {
      const d = drag.current; if (!d) return;
      const s = ref.current;
      const { w: W, h: H } = s.size;
      const dxF = g.dx / W, dyF = g.dy / H;

      if (d.type === "draw" || d.type === "marquee") {
        const cx = d.startX + dxF, cy = d.startY + dyF;
        setLiveBoth({ kind: d.type, x: Math.min(d.startX, cx), y: Math.min(d.startY, cy), w: Math.abs(dxF), h: Math.abs(dyF) });
      } else if (d.type === "move") {
        const o = d.orig;
        s.onChange?.({ ...o, x: clamp(o.x + dxF, 0, 1 - o.w), y: clamp(o.y + dyF, 0, 1 - o.h) });
      } else if (d.type === "group") {
        const minX = Math.min(...d.orig.map((b) => b.x)), maxX = Math.max(...d.orig.map((b) => b.x + b.w));
        const minY = Math.min(...d.orig.map((b) => b.y)), maxY = Math.max(...d.orig.map((b) => b.y + b.h));
        const ddx = clamp(dxF, -minX, 1 - maxX), ddy = clamp(dyF, -minY, 1 - maxY);
        s.onChangeMany?.(d.orig.map((b) => ({ ...b, x: b.x + ddx, y: b.y + ddy })));
      } else if (d.type === "resize") {
        const o = d.orig; let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
        if (d.corner.includes("w")) x1 = clamp(o.x + dxF, 0, x2 - MIN);
        if (d.corner.includes("e")) x2 = clamp(o.x + o.w + dxF, x1 + MIN, 1);
        if (d.corner.includes("n")) y1 = clamp(o.y + dyF, 0, y2 - MIN);
        if (d.corner.includes("s")) y2 = clamp(o.y + o.h + dyF, y1 + MIN, 1);
        s.onChange?.({ ...o, x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
      }
    },

    onPanResponderRelease: () => {
      const d = drag.current; const s = ref.current;
      if (d?.type === "draw") {
        const r = liveRef.current;
        if (r && r.w > MIN && r.h > MIN) s.onCreate?.({ x: r.x, y: r.y, w: r.w, h: r.h });
      } else if (d?.type === "marquee") {
        const m = liveRef.current;
        if (m) {
          const hit = (b) => b.x < m.x + m.w && b.x + b.w > m.x && b.y < m.y + m.h && b.y + b.h > m.y;
          s.onSelectIds?.(s.boxes.filter(hit).map((b) => b.id));
        }
      }
      drag.current = null; setLiveBoth(null);
    },
  }), []);

  const selected = new Set(selectedIds);
  const showHandles = mode === "draw";

  return (
    <View
      style={[styles.wrap, { aspectRatio: aspect }]}
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      {...responder.panHandlers}
    >
      <Image
        source={{ uri: imageUri }}
        style={StyleSheet.absoluteFill}
        resizeMode="stretch"
        onLoad={(e) => {
          const src = e?.nativeEvent?.source;
          if (src?.width && src?.height) setAspect(src.width / src.height);
        }}
      />

      {ghostBoxes.map((g, i) => (
        <View key={`ghost-${i}`} pointerEvents="none"
          style={[styles.ghost, { left: `${g.x * 100}%`, top: `${g.y * 100}%`, width: `${g.w * 100}%`, height: `${g.h * 100}%` }]} />
      ))}

      {boxes.map((b) => {
        const color = KIND_COLORS[b.kind || "unclassified"];
        const isSel = selected.has(b.id);
        return (
          <View key={b.id} pointerEvents="none"
            style={[styles.box, { borderColor: color, left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` },
              isSel && styles.boxSelected]}>
            <View style={[styles.label, { backgroundColor: color }]}>
              <Text style={styles.labelText} numberOfLines={1}>{b.label || "?"}</Text>
            </View>
            {showHandles && isSel && ["nw", "ne", "sw", "se"].map((c) => (
              <View key={c} style={[styles.handle, HANDLE_POS[c]]} />
            ))}
          </View>
        );
      })}

      {live && (
        <View pointerEvents="none"
          style={[live.kind === "marquee" ? styles.marquee : styles.drawing,
            { left: `${live.x * 100}%`, top: `${live.y * 100}%`, width: `${live.w * 100}%`, height: `${live.h * 100}%` }]} />
      )}
    </View>
  );
}

const HANDLE_POS = {
  nw: { left: -6, top: -6 }, ne: { right: -6, top: -6 },
  sw: { left: -6, bottom: -6 }, se: { right: -6, bottom: -6 },
};

const styles = StyleSheet.create({
  wrap: { width: "100%", backgroundColor: "#eee", position: "relative", overflow: "hidden" },
  box: { position: "absolute", borderWidth: 2, backgroundColor: "rgba(37,99,235,0.08)" },
  boxSelected: { borderWidth: 2.5, backgroundColor: "rgba(37,99,235,0.18)" },
  label: { position: "absolute", top: -18, left: -2, paddingHorizontal: 4, borderRadius: 3, maxWidth: 120 },
  labelText: { color: "#fff", fontSize: 10, fontWeight: "700" },
  handle: { position: "absolute", width: 12, height: 12, borderRadius: 6, backgroundColor: "#fff", borderWidth: 2, borderColor: "#2563eb" },
  drawing: { position: "absolute", borderWidth: 2, borderColor: "#2563eb", borderStyle: "dashed", backgroundColor: "rgba(37,99,235,0.1)" },
  ghost: { position: "absolute", borderWidth: 1, borderColor: "#f59e0b", borderStyle: "dashed", backgroundColor: "rgba(245,158,11,0.08)" },
  marquee: { position: "absolute", borderWidth: 1, borderColor: "#2563eb", borderStyle: "dashed", backgroundColor: "rgba(37,99,235,0.12)" },
});
