import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import type { User } from "firebase/auth";
import { db } from "./firebase";

const pendingProfileKey = (uid: string) => `sunnet-pending-profile-${uid}`;

function getPreferredCountry(): { countryCode: string; countryName: string } {
  const storedCode = (localStorage.getItem("sunnet-country") || "NG").toUpperCase();
  const countryCode = /^[A-Z]{2}$/.test(storedCode) ? storedCode : "NG";
  const countryName = new Intl.DisplayNames(["en"], { type: "region" }).of(countryCode) || countryCode;
  return { countryCode, countryName };
}

/** Creates the signed-in user's profile once their email is verified. */
export async function ensureUserProfile(user: User): Promise<void> {
  if (!db) throw new Error("SUNNET database is not connected.");
  if (!user.emailVerified) throw new Error("Verify your email before creating your SUNNET profile.");

  const profileRef = doc(db, "users", user.uid);
  const existing = await getDoc(profileRef);
  if (existing.exists()) {
    const preferredCountry = getPreferredCountry();
    if (existing.data().countryCode !== preferredCountry.countryCode || existing.data().countryName !== preferredCountry.countryName) {
      await updateDoc(profileRef, { ...preferredCountry, updatedAt: serverTimestamp() });
    }
    localStorage.removeItem(pendingProfileKey(user.uid));
    return;
  }

  let pending: { displayName?: string } = {};
  try {
    const raw = localStorage.getItem(pendingProfileKey(user.uid));
    if (raw) pending = JSON.parse(raw) as typeof pending;
  } catch {
    pending = {};
  }

  const displayName = pending.displayName?.trim() || user.displayName || user.email?.split("@")[0] || "SUNNET member";
  await setDoc(profileRef, {
    uid: user.uid,
    role: "buyer",
    email: user.email ?? "",
    displayName,
    status: "active",
    emailVerified: true,
    ...getPreferredCountry(),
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


/** Persist the user's preferred marketplace country to their single SUNNET profile. */
export async function savePreferredCountry(uid: string, countryCode: string, countryName: string): Promise<void> {
  if (!db) throw new Error("SUNNET database is not connected.");
  if (!/^[A-Z]{2}$/.test(countryCode) || !countryName.trim()) throw new Error("Choose a valid country.");
  await updateDoc(doc(db, "users", uid), { countryCode, countryName: countryName.trim(), updatedAt: serverTimestamp() });
}
