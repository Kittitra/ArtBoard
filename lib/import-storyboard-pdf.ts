// ใช้ฝั่ง client เท่านั้น: แปลงแต่ละหน้าของ PDF เป็นรูป JPG แล้วสร้าง storyboard (1 หน้า = 1 shot)

import { createStoryboardFromPdf, getStoryboardUploadSignature } from "@/action/storyboard";
import type { PDFDocumentProxy } from "pdfjs-dist";

export const MAX_PDF_PAGES = 100;
const MAX_PDF_BYTES = 100 * 1024 * 1024; // 100 MB
const RENDER_LONG_SIDE = 1600; // px

export const openPdf = async (file: File): Promise<PDFDocumentProxy> => {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    throw new Error("Please select a PDF file.");
  }
  if (file.size > MAX_PDF_BYTES) throw new Error("The PDF must be 100 MB or smaller.");

  // โหลดเฉพาะตอนใช้ เพราะ pdf.js ใช้ได้แค่ใน browser
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.js",
    import.meta.url
  ).toString();

  let doc: PDFDocumentProxy;
  try {
    doc = await pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      isEvalSupported: false, // ปิดช่องโหว่ CVE-2024-4367 ของ pdf.js รุ่นก่อน 4.2
    }).promise;
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException") {
      throw new Error("This PDF is password protected.");
    }
    throw new Error("Can't read this PDF file.");
  }

  if (doc.numPages > MAX_PDF_PAGES) {
    await doc.destroy();
    throw new Error(`You can import up to ${MAX_PDF_PAGES} pages.`);
  }
  return doc;
};

export const renderPdfPage = async (doc: PDFDocumentProxy, pageNumber: number): Promise<Blob> => {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({
    scale: RENDER_LONG_SIDE / Math.max(base.width, base.height),
  });

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const canvasContext = canvas.getContext("2d");
  if (!canvasContext) throw new Error("Can't render this PDF.");

  await page.render({ canvasContext, viewport, background: "#ffffff" }).promise;
  page.cleanup();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.88)
  );
  canvas.width = canvas.height = 0; // คืนหน่วยความจำ
  if (!blob) throw new Error(`Can't render page ${pageNumber}.`);
  return blob;
};

export const importStoryboardPdf = async ({
  file,
  title,
  projectId,
  onProgress,
}: {
  file: File;
  title: string;
  projectId: string;
  onProgress?: (done: number, total: number) => void;
}) => {
  const doc = await openPdf(file);
  try {
    const sig = await getStoryboardUploadSignature(projectId);
    if ("error" in sig) throw new Error(sig.error);

    const imageUrls: string[] = [];
    onProgress?.(0, doc.numPages);

    // ทำทีละหน้า ไม่ให้กินหน่วยความจำเมื่อ PDF ยาว
    for (let n = 1; n <= doc.numPages; n++) {
      const blob = await renderPdfPage(doc, n);

      const form = new FormData();
      form.append("file", blob, `page-${n}.jpg`);
      form.append("api_key", sig.apiKey);
      form.append("timestamp", String(sig.timestamp));
      form.append("signature", sig.signature);
      form.append("folder", sig.folder);
      form.append("allowed_formats", sig.allowedFormats);

      const res = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.secure_url) {
        const reason = data?.error?.message ? `: ${data.error.message}` : "";
        throw new Error(`Failed to upload page ${n}${reason}`);
      }

      imageUrls.push(data.secure_url as string);
      onProgress?.(n, doc.numPages);
    }

    const result = await createStoryboardFromPdf({ title, projectId, imageUrls });
    if (result.error || !result.newStoryboard) {
      throw new Error(result.error ?? "Failed to import storyboard.");
    }
    return result.newStoryboard;
  } finally {
    await doc.destroy();
  }
};
