import { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from "react-native";

// Live in-browser camera capture (web only — native platforms use
// ImagePicker.launchCameraAsync() instead, see StudentUpload.js). Talks to
// getUserMedia directly so it works with any video input the OS exposes,
// including external/USB webcams, not just a device the OS treats as a
// "camera app" source. Stays open across captures so a multi-page
// assignment can be shot in one sitting; each "Capture" tap hands one
// photo up to the parent immediately and keeps the stream running.
export default function CameraCapture({ visible, capturedCount, processing, onCapture, onClose }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState(null);
  const [deviceListOpen, setDeviceListOpen] = useState(false);
  const [error, setError] = useState(null);

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    if (!visible) {
      stopStream();
      return;
    }
    setError(null);
    let cancelled = false;

    (async () => {
      try {
        const constraints = { video: deviceId ? { deviceId: { exact: deviceId } } : true, audio: false };
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stopStream();
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;

        // Device labels only populate once permission has been granted, so
        // this has to run after getUserMedia succeeds, not before.
        const all = await navigator.mediaDevices.enumerateDevices();
        const cams = all.filter((d) => d.kind === "videoinput");
        if (!cancelled) setDevices(cams);
      } catch (err) {
        if (cancelled) return;
        setError(
          err.name === "NotFoundError"
            ? "No camera was found on this device."
            : err.name === "NotAllowedError"
            ? "Camera access was denied. Allow camera permission in your browser and try again."
            : `Couldn't access the camera (${err.message || err.name}).`
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [visible, deviceId]);

  // Release the camera if the whole screen unmounts while it's open.
  useEffect(() => stopStream, []);

  const capture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d").drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        onCapture(new File([blob], `photo-${Date.now()}.jpg`, { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.92
    );
  };

  const handleClose = () => {
    stopStream();
    onClose();
  };
  const selectDevice = (d) => {
    setDeviceId(d.deviceId);
    setDeviceListOpen(false);
  };

  if (!visible) return null;

  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        <Text style={styles.title}>Take a photo</Text>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : (
          // eslint-disable-next-line react/no-unknown-property -- raw DOM element, web-only render path
          <video ref={videoRef} autoPlay playsInline muted style={videoStyle} />
        )}

        {devices.length > 1 && (
          <>
            <Pressable style={styles.deviceButton} onPress={() => setDeviceListOpen((o) => !o)}>
              <Text style={styles.deviceButtonText}>
                {devices.find((d) => d.deviceId === deviceId)?.label || "Choose a camera…"}
              </Text>
            </Pressable>
            {deviceListOpen && (
              <View style={styles.deviceList}>
                {devices.map((d, i) => (
                  <Pressable key={d.deviceId || i} style={styles.deviceItem} onPress={() => selectDevice(d)}>
                    <Text>{d.label || `Camera ${i + 1}`}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}

        {capturedCount > 0 && (
          <Text style={styles.countText}>
            {capturedCount} photo{capturedCount === 1 ? "" : "s"} captured so far.
          </Text>
        )}

        {processing && (
          <View style={styles.processingRow}>
            <ActivityIndicator size="small" />
            <Text style={styles.countText}>Cleaning up your photo…</Text>
          </View>
        )}

        <View style={styles.actions}>
          <Pressable style={styles.doneBtn} onPress={handleClose}>
            <Text style={styles.doneBtnText}>Done</Text>
          </Pressable>
          {!error && (
            <Pressable style={[styles.captureBtn, processing && styles.disabled]} onPress={capture} disabled={processing}>
              <Text style={styles.captureBtnText}>Capture</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const videoStyle = { width: "100%", maxHeight: 360, backgroundColor: "#000", borderRadius: 8 };

const styles = StyleSheet.create({
  backdrop: {
    position: "fixed",
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    zIndex: 1000,
  },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 16, width: "100%", maxWidth: 480 },
  title: { fontSize: 16, fontWeight: "700", marginBottom: 12, color: "#111827" },
  errorBox: { backgroundColor: "#fee2e2", borderRadius: 8, padding: 14 },
  errorText: { color: "#991b1b" },
  deviceButton: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, marginTop: 10 },
  deviceButtonText: { color: "#374151" },
  deviceList: { borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, marginTop: 4, backgroundColor: "#fff" },
  deviceItem: { paddingHorizontal: 12, paddingVertical: 10 },
  countText: { color: "#6b7280", fontSize: 12, marginTop: 10 },
  processingRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
  actions: { flexDirection: "row", gap: 12, marginTop: 16 },
  doneBtn: { flex: 1, borderRadius: 8, paddingVertical: 12, alignItems: "center", backgroundColor: "#e5e7eb" },
  doneBtnText: { color: "#374151", fontWeight: "600" },
  captureBtn: { flex: 1, borderRadius: 8, paddingVertical: 12, alignItems: "center", backgroundColor: "#2563eb" },
  captureBtnText: { color: "#fff", fontWeight: "700" },
  disabled: { opacity: 0.5 },
});
