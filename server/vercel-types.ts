import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * Structural types for Vercel's Node.js function request/response objects.
 * These are runtime-provided objects; this file contains types only.
 */
export interface VercelRequest extends IncomingMessage {
  query: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface VercelResponse extends ServerResponse {
  status(code: number): this;
  json(body: unknown): this;
  send(body: unknown): this;
}
