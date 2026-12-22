import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "./firebase";

const pendingProfileKey = (uid: string) => `sunnet-pending-profile-${uid}`;

/** Creates the signed-in user's profile once their email is verified. */
export async function ensureUserProfile(user: User): Promise<void> {
  if (!db) throw new Error("SUNNET database is not connected.");
  if (!user.emailVerified) throw new Error("Verify your email before creating your SUNNET profile.");

  const profileRef = doc(db, "users", user.uid);
  const existing = await getDoc(profileRef);
  if (existing.exists()) {
    localStorage.removeItem(pendingProfileKey(user.uid));
    return;
  }

  let pending: { displayName?: string; role?: "buyer" | "seller" } = {};
  try {
    const raw = localStorage.getItem(pendingProfileKey(user.uid));
    if (raw) pending = JSON.parse(raw) as typeof pending;
  } catch {
    pending = {};
  }

  const displayName = pending.displayName?.trim() || user.displayName || user.email?.split("@")[0] || "SUNNET member";
  const role = pending.role === "seller" ? "seller" : "buyer";
  await setDoc(profileRef, {
    uid: user.uid,
    email: user.email ?? "",
    displayName,
    role,
    status: "active",
    emailVerified: true,
    countryCode: "NG",
    sellerVerification: "unverified",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  localStorage.removeItem(pendingProfileKey(user.uid));
}

export async function getSellerProfile(uid: string): Promise<{ role?: string; sellerVerification?: string; status?: string } | null> {
  if (!db) return null;
  const snapshot = await getDoc(doc(db, "users", uid));
  return snapshot.exists() ? snapshot.data() as { role?: string; sellerVerification?: string; status?: string } : null;
}
