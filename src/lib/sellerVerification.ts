import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "./firebase";

export interface SellerVerificationInput {
  businessName: string;
  phone: string;
  businessType: string;
}

export async function submitSellerVerification(uid: string, input: SellerVerificationInput): Promise<void> {
  if (!db) throw new Error("SUNNET database is not connected.");
  const profileRef = doc(db, "users", uid);
  const profile = await getDoc(profileRef);
  if (!profile.exists() || profile.data().status !== "active") {
    throw new Error("An active SUNNET account is required to request seller verification.");
  }
  if (profile.data().sellerVerification === "verified") {
    throw new Error("This seller account is already verified.");
  }
  const requestRef = doc(db, "sellerVerificationRequests", uid);
  const existing = await getDoc(requestRef);
  if (existing.exists() && existing.data().status === "pending") {
    throw new Error("Your seller verification request is already awaiting review.");
  }
  const payload = {
    uid,
    businessName: input.businessName.trim(),
    phone: input.phone.trim(),
    businessType: input.businessType.trim(),
    status: "pending",
    updatedAt: serverTimestamp()
  };
  if (existing.exists()) {
    await updateDoc(requestRef, payload);
  } else {
    await setDoc(requestRef, { ...payload, createdAt: serverTimestamp() });
  }
}
