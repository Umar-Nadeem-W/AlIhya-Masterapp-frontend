import client from "../../api/client";
import { API_URL } from "../../config";

export const listTemplates = (search = "") =>
  client.get("/api/templates", { params: { search } }).then((r) => r.data);

export const getTemplate = (id) =>
  client.get(`/api/templates/${id}`).then((r) => r.data);

export const updateTemplate = (id, patch) =>
  client.put(`/api/templates/${id}`, patch).then((r) => r.data);

export const saveAnswers = (id, answerContent) =>
  client.put(`/api/templates/${id}/answers`, { answer_content: answerContent }).then((r) => r.data);

export const deleteTemplate = (id) => client.delete(`/api/templates/${id}`);

export const listBooks = (search = "") =>
  client.get("/api/books", { params: { search } }).then((r) => r.data);

// Public rendered-page image URL (no auth header needed).
export const pageImageUrl = (id, n) => `${API_URL}/api/templates/${id}/pages/${n}`;

// Upload a picked PDF (expo-document-picker asset) -> creates a draft template.
export async function createTemplate(asset) {
  const form = new FormData();
  if (asset.file) {
    // Web: the picker gives a real File object.
    form.append("pdf", asset.file);
  } else {
    // Native: append the file descriptor.
    form.append("pdf", { uri: asset.uri, name: asset.name || "worksheet.pdf", type: asset.mimeType || "application/pdf" });
  }
  const { data } = await client.post("/api/templates", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

// --- Attempts (Phase B) -----------------------------------------------------

export const listAttempts = (params = {}) =>
  client.get("/api/attempts", { params }).then((r) => r.data);

export const getAttempt = (id) =>
  client.get(`/api/attempts/${id}`).then((r) => r.data);

export const scoreAttempt = (id, payload) =>
  client.put(`/api/attempts/${id}/score`, payload).then((r) => r.data);

export const deleteAttempt = (id) => client.delete(`/api/attempts/${id}`);

// Reassign a submitted (not yet scored) attempt to a different template.
export const updateAttemptTemplate = (id, templateId) =>
  client.put(`/api/attempts/${id}`, { template_id: templateId }).then((r) => r.data);

// Checking-lock: claim/resume (409 if another teacher currently holds it),
// and release into a 15s grace window on cancel. See attempts.routes.js's
// activeLockHolder() for the exact rules.
export const lockAttempt = (id) => client.post(`/api/attempts/${id}/check-lock`).then((r) => r.data);
export const unlockAttempt = (id) => client.post(`/api/attempts/${id}/check-unlock`).then((r) => r.data);

// Public scan file URL (served like /uploads).
export const scanFileUrl = (relativeUrl) => `${API_URL}${relativeUrl}`;

// Count a picked PDF's pages without submitting anything — used by the
// student upload flow to validate length against the template's page_no
// before the real submit.
export async function countPdfPages(asset) {
  const form = new FormData();
  if (asset.file) {
    form.append("pdf", asset.file);
  } else {
    form.append("pdf", { uri: asset.uri, name: asset.name || "worksheet.pdf", type: asset.mimeType || "application/pdf" });
  }
  const { data } = await client.post("/api/attempts/pdf-page-count", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

// Auto-crop + black-and-white "scan" filter for a freshly camera-captured
// photo (CamScanner-style). `asset` is a single web/native photo asset;
// returns a Blob of the processed PNG. Only used for the camera-capture
// flow, not library uploads.
export async function scanPhoto(asset) {
  const form = new FormData();
  if (asset.file) {
    form.append("image", asset.file);
  } else {
    form.append("image", { uri: asset.uri, name: asset.name || "photo.jpg", type: asset.mimeType || "image/jpeg" });
  }
  const { data } = await client.post("/api/attempts/scan-photo", form, {
    headers: { "Content-Type": "multipart/form-data" },
    responseType: "blob",
  });
  return data;
}

// Submit a completed worksheet for a template. `assets` is an array of
// expo-document-picker / expo-image-picker asset objects (web: has `.file`,
// native: has `.uri`/`.name`/`.mimeType`).
export async function submitAttempt(templateId, assets) {
  const form = new FormData();
  form.append("template_id", templateId);
  assets.forEach((asset, i) => {
    if (asset.file) {
      form.append("files", asset.file);
    } else {
      form.append("files", {
        uri: asset.uri,
        name: asset.name || asset.fileName || `scan-${i}`,
        type: asset.mimeType || "application/octet-stream",
      });
    }
  });
  const { data } = await client.post("/api/attempts", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

// --- OCR grading (Phase B2) -------------------------------------------------

// Warp the attempt's scan to canonical size and cache plain page images for
// the box-adjustment UI. Returns { boxes, pages }.
export const previewAttemptBoxes = (id) =>
  client.post(`/api/attempts/${id}/preview`).then((r) => r.data);

// Public warped-page image URL (no auth header needed, like pageImageUrl).
export const warpedPageUrl = (id, n) => `${API_URL}/api/attempts/${id}/warped/${n}`;

// Run OCR: payload = { boxes, metadata_mode, answer_mode }.
export const runAttemptOcr = (id, payload) =>
  client.post(`/api/attempts/${id}/ocr`, payload).then((r) => r.data);
