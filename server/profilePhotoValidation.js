import { Buffer } from "node:buffer";

export const PROFILE_PHOTO_MIME_TO_FORMAT = Object.freeze({
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
});

export const MAX_PROFILE_PHOTO_BYTES = 3 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function decodeProfilePhotoDataUrl(value) {
  if (typeof value !== "string") return null;
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return null;

  const mime = match[1];
  const encoded = match[2];
  const bytes = Buffer.from(encoded, "base64");
  if (!bytes.length || bytes.length > MAX_PROFILE_PHOTO_BYTES || bytes.toString("base64") !== encoded) return null;

  const isJpeg = mime === "image/jpeg" && bytes.length >= 3 &&
    bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = mime === "image/png" && bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(PNG_SIGNATURE);
  const isWebp = mime === "image/webp" && bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP";

  if (!isJpeg && !isPng && !isWebp) return null;
  return { bytes, mime };
}
