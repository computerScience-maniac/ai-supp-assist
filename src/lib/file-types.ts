/**
 * Upload rules shared by the browser (file picker) and the server (validation).
 */

export const ALLOWED_EXTENSIONS = [".pdf", ".txt", ".md", ".markdown"] as const;

/** Value for the <input type="file" accept="..."> attribute. */
export const ACCEPT_ATTRIBUTE = ALLOWED_EXTENSIONS.join(",");

/** Vercel rejects request bodies over 4.5 MB, so we stay safely below that. */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

export function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? "" : fileName.slice(dot).toLowerCase();
}

export function isAllowedFile(fileName: string): boolean {
  return (ALLOWED_EXTENSIONS as readonly string[]).includes(getExtension(fileName));
}
