import type { VercelRequest, VercelResponse } from "../../server/vercel-types.js";
import { walletReadHandler, walletDepositHandler, walletVerifyHandler, walletWithdrawHandler } from "../../server/walletRoutes.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const route = typeof req.query.route === "string" ? req.query.route : "";
  if (route === "" || route === "index") return walletReadHandler(req, res);
  if (route === "deposit") return walletDepositHandler(req, res);
  if (route === "verify") return walletVerifyHandler(req, res);
  if (route === "withdraw") return walletWithdrawHandler(req, res);
  return res.status(404).json({ error: "Unknown wallet endpoint." });
}