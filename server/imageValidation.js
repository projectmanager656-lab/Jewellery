import { HttpError } from "./errors.js";

const mimeByHeader = (buffer) => {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp" && /^(avif|avis)$/.test(buffer.toString("ascii", 8, 12))) return "image/avif";
  return "";
};

export function assertImageFiles(files = []) {
  for (const file of files) {
    const actualMime = mimeByHeader(file.buffer ?? Buffer.alloc(0));
    if (!actualMime || actualMime !== file.mimetype) {
      throw new HttpError(400, `The file “${String(file.originalname ?? "image").slice(0, 120)}” is not a valid ${file.mimetype} image.`);
    }
  }
}
