/*
 * Images and attachments in Storage (supabase/migrations/20261201000000_email_files.sql). Shared by the
 * server actions (fileActions.ts) and the browser upload below.
 */

export const IMAGE_BUCKET = "email-images";
export const ATTACHMENT_BUCKET = "email-attachments";

/** An attachment saved on an automatic email. */
export interface StoredAttachment {
  id: string;
  name: string;
  size: number;
}

/** The type each file is stored with, by extension: the editor's accepted files (email-editor/copy.ts). */
const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  txt: "text/plain",
  csv: "text/csv",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export function contentTypeFor(fileName: string): string | null {
  const ext = fileName.slice(fileName.lastIndexOf(".") + 1).toLowerCase();
  return TYPES[ext] ?? null;
}

/** Storage keys take a limited set of characters; the name members see is kept separately. */
export function storageName(fileName: string): string {
  return fileName.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/^-+|-+$/g, "").slice(-120) || "file";
}

/**
 * Sends a file to a signed upload URL (createSignedUploadUrl), reporting progress from 0 to 1. A plain
 * PUT, as storage-js's uploadToSignedUrl does, but through XMLHttpRequest, which reports upload progress
 * where fetch doesn't.
 */
export function putFile(signedUrl: string, file: File, contentType: string, onProgress?: (progress: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl);
    xhr.setRequestHeader("content-type", contentType);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Upload failed"));
    xhr.send(file);
  });
}
