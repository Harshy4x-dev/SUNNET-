import type { VercelRequest, VercelResponse } from "@vercel/node";
import { adminServices, methodNotAllowed } from "../../server/admin";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "GET") return methodNotAllowed(res, "GET");
  const header = req.headers.authorization;
  const token = typeof header === "string" && header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Sign in to view your wallet." });
  try {
    const { auth, db } = adminServices();
    const user = await auth.verifyIdToken(token, true);
    if (user.email_verified !== true) return res.status(403).json({ error: "Verify your email to use your wallet." });
    const walletRef = db.collection("wallets").doc(user.uid);
    const wallet = await walletRef.get();
    if (!wallet.exists) await walletRef.create({ uid: user.uid, currency: "NGN", balanceMinor: 0, availableMinor: 0, reservedMinor: 0, createdAt: new Date(), updatedAt: new Date() });
    const current = (await walletRef.get()).data()!;
    const tx = await db.collection("walletTransactions").where("uid", "==", user.uid).orderBy("createdAt", "desc").limit(30).get();
    return res.status(200).json({ wallet: { balanceMinor: Number(current.balanceMinor ?? 0), availableMinor: Number(current.availableMinor ?? current.balanceMinor ?? 0), reservedMinor: Number(current.reservedMinor ?? 0), currency: "NGN" }, transactions: tx.docs.map(d => ({ id: d.id, ...d.data(), createdAt: d.data().createdAt?.toDate?.()?.toISOString?.() ?? null })) });
  } catch (error) { return res.status(401).json({ error: error instanceof Error ? error.message : "Could not load wallet." }); }
}
