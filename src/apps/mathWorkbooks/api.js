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
