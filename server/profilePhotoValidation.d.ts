import type { Buffer } from "node:buffer";

export declare const MAX_PROFILE_PHOTO_BYTES: number;
export declare const PROFILE_PHOTO_MIME_TO_FORMAT: Readonly<Record<string, string>>;
export declare function decodeProfilePhotoDataUrl(
  value: unknown
): { bytes: Buffer; mime: string } | null;
