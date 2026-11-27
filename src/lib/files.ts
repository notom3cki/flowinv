// Browser-side file helpers: split big files into small parts the AI reader can handle.

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export async function fileToBase64(file: Blob): Promise<string> {
  return bytesToBase64(new Uint8Array(await file.arrayBuffer()));
}

const PDF_PAGES_PER_PART = 2;
const SHEET_ROWS_PER_PART = 80;
const SHEET_HEADER_ROWS = 6;

export type FilePart = { kind: "pdf" | "text"; content: string };

export async function splitPdf(file: Blob): Promise<FilePart[]> {
  const { PDFDocument } = await import("pdf-lib");
  const source = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
  const total = source.getPageCount();
  const parts: FilePart[] = [];
  for (let start = 0; start < total; start += PDF_PAGES_PER_PART) {
    const part = await PDFDocument.create();
    const indexes = Array.from({ length: Math.min(PDF_PAGES_PER_PART, total - start) }, (_, i) => start + i);
    for (const page of await part.copyPages(source, indexes)) part.addPage(page);
    parts.push({ kind: "pdf", content: bytesToBase64(await part.save()) });
  }
  return parts;
}

export async function splitSpreadsheet(file: Blob): Promise<FilePart[]> {
  const { default: readXlsx } = await import("read-excel-file/universal");
  const sheets = await readXlsx(file);
  const parts: FilePart[] = [];
  for (const sheet of sheets) {
    const lines = sheet.data
      .map((row) => row.map((cell) => (cell == null ? "" : cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell).trim())))
      .filter((row) => row.some((cell) => cell !== ""))
      .map((row) => row.join(" | "));
    if (lines.length === 0) continue;
    const header = lines.slice(0, SHEET_HEADER_ROWS);
    const body = lines.slice(SHEET_HEADER_ROWS);
    if (body.length === 0) {
      parts.push({ kind: "text", content: `Sheet "${sheet.sheet}"\n${header.join("\n")}` });
      continue;
    }
    for (let i = 0; i < body.length; i += SHEET_ROWS_PER_PART) {
      parts.push({
        kind: "text",
        content: `Sheet "${sheet.sheet}"\n${header.join("\n")}\n${body.slice(i, i + SHEET_ROWS_PER_PART).join("\n")}`,
      });
    }
  }
  return parts;
}

/** Shrinks a phone photo so it uploads fast and stays readable. */
export async function photoToJpegBase64(file: Blob, maxSide = 2200): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("Could not read this photo.");
  return fileToBase64(blob);
}

/** Runs tasks a few at a time, keeping results in order. */
export async function runLimited<T, R>(
  items: T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
  onDone?: (done: number) => void,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await task(items[i] as T, i);
        onDone?.(++done);
      }
    }),
  );
  return results;
}

export const safeFileName = (name: string) => name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(-80);
