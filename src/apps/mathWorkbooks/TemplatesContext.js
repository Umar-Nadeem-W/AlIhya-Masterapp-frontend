import { createContext, useContext, useMemo, useState } from "react";

// In-memory store standing in for the `Templates` DB table until the backend
// exists. Each template is shaped like a Templates row so wiring it to MySQL
// later is a drop-in. `bounding_boxes` mirrors the SQL default scaffold.
const TemplatesContext = createContext(null);

const emptyBoundingBoxes = () => ({
  metadata: {},
  answer_boxes: {},
});

export function TemplatesProvider({ children }) {
  const [templates, setTemplates] = useState([]);
  // Local id counter stands in for the DB AUTO_INCREMENT template_id.
  const [nextId, setNextId] = useState(1);

  // Called on PDF upload — creates a draft row immediately (matches
  // "uploading a PDF creates a new item in the Templates table").
  const createDraft = ({ pdfName, pdfUri, editorId }) => {
    const template = {
      template_id: nextId,
      status: "draft",
      name: "",
      page_count: "",
      pdf_link: pdfUri || pdfName || "",
      pdf_name: pdfName || "",
      book_id: null,
      book_name: "",
      editor_id: editorId,
      bounding_boxes: emptyBoundingBoxes(),
      answer_content: {},
    };
    setTemplates((prev) => [...prev, template]);
    setNextId((n) => n + 1);
    return template.template_id;
  };

  const getById = (id) => templates.find((t) => t.template_id === id);

  const updateTemplate = (id, patch) => {
    setTemplates((prev) =>
      prev.map((t) => (t.template_id === id ? { ...t, ...patch } : t))
    );
  };

  const deleteTemplate = (id) => {
    setTemplates((prev) => prev.filter((t) => t.template_id !== id));
  };

  const value = useMemo(
    () => ({ templates, createDraft, getById, updateTemplate, deleteTemplate }),
    [templates]
  );

  return <TemplatesContext.Provider value={value}>{children}</TemplatesContext.Provider>;
}

export function useTemplates() {
  const ctx = useContext(TemplatesContext);
  if (!ctx) throw new Error("useTemplates must be used within a TemplatesProvider");
  return ctx;
}
