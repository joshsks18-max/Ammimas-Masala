import "server-only";
import { randomUUID } from "node:crypto";
import { q } from "./db";

const IMAGE_TYPES = ["image/webp", "image/avif", "image/jpeg", "image/png"];

export async function saveUpload(file: File, kind: "image" | "model") {
  const limit = kind === "image" ? 4 * 1024 * 1024 : 15 * 1024 * 1024;
  if (file.size === 0) throw new Error("The file is empty.");
  if (file.size > limit) throw new Error(`Files must be under ${limit / 1024 / 1024}MB.`);
  if (kind === "image" && !IMAGE_TYPES.includes(file.type)) throw new Error("Upload a WebP, AVIF, JPEG or PNG image.");
  if (kind === "model" && !file.name.toLowerCase().endsWith(".glb"))
    throw new Error("Upload a .glb model (Draco or Meshopt compressed).");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (kind === "model" && bytes.subarray(0, 4).toString() !== "glTF") throw new Error("That file isn't a valid GLB model.");
  if (kind === "image" && !looksLikeImage(bytes)) throw new Error("That file isn't a valid image.");
  const id = randomUUID();
  await q("INSERT INTO media (id, mime, filename, bytes) VALUES ($1,$2,$3,$4)", [
    id,
    kind === "model" ? "model/gltf-binary" : file.type,
    file.name.slice(0, 200),
    bytes,
  ]);
  return id;
}

function looksLikeImage(b: Buffer) {
  const hex = b.subarray(0, 12).toString("hex");
  return (
    hex.startsWith("ffd8ff") || // jpeg
    hex.startsWith("89504e47") || // png
    (b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") ||
    b.subarray(4, 12).toString().startsWith("ftypavi")
  );
}
