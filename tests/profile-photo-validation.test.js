import { test } from "node:test";
import { strict as assert } from "node:assert";
import { Buffer } from "node:buffer";
import {
  decodeProfilePhotoDataUrl,
  PROFILE_PHOTO_MIME_TO_FORMAT,
} from "../server/profilePhotoValidation.js";

function dataUrl(mime, bytes) {
  return `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
}

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const webp = Buffer.from("RIFF\x00\x00\x00\x00WEBP");

test("accepts JPEG, PNG and WebP only when MIME and magic bytes agree", () => {
  assert.equal(decodeProfilePhotoDataUrl(dataUrl("image/jpeg", jpeg)).mime, "image/jpeg");
  assert.equal(decodeProfilePhotoDataUrl(dataUrl("image/png", png)).mime, "image/png");
  assert.equal(decodeProfilePhotoDataUrl(dataUrl("image/webp", webp)).mime, "image/webp");
  assert.deepEqual(PROFILE_PHOTO_MIME_TO_FORMAT, {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  });
});

test("rejects MIME spoofing when bytes do not match the declared image type", () => {
  assert.equal(decodeProfilePhotoDataUrl(dataUrl("image/png", jpeg)), null);
  assert.equal(decodeProfilePhotoDataUrl(dataUrl("image/jpeg", png)), null);
  assert.equal(decodeProfilePhotoDataUrl(dataUrl("image/webp", jpeg)), null);
});

test("rejects unsupported, malformed and non-base64 data URLs", () => {
  assert.equal(decodeProfilePhotoDataUrl("https://example.com/photo.png"), null);
  assert.equal(decodeProfilePhotoDataUrl("data:image/svg+xml;base64,PHN2Zz4="), null);
  assert.equal(decodeProfilePhotoDataUrl("data:image/png;base64,%%%"), null);
  assert.equal(decodeProfilePhotoDataUrl("data:image/png,not-base64"), null);
  assert.equal(decodeProfilePhotoDataUrl(null), null);
});

test("rejects empty and oversized payloads", () => {
  assert.equal(decodeProfilePhotoDataUrl("data:image/png;base64,"), null);
  const oversized = Buffer.concat([png, Buffer.alloc(3 * 1024 * 1024)]);
  assert.equal(decodeProfilePhotoDataUrl(dataUrl("image/png", oversized)), null);
});

test("rejects non-canonical base64 padding", () => {
  assert.equal(decodeProfilePhotoDataUrl("data:image/png;base64,iVBORw0KGgo==="), null);
});
