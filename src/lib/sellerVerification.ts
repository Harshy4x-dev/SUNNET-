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
  const businessName = input.businessName.trim();
  const phone = input.phone.trim();
  const businessType = input.businessType.trim();
  if (businessName.length < 2 || businessName.length > 120) throw new Error("Business name must be between 2 and 120 characters.");
  if (phone.length < 7 || phone.length > 24) throw new Error("Contact phone must be between 7 and 24 characters.");
  if (businessType.length < 2 || businessType.length > 80) throw new Error("Business type must be between 2 and 80 characters.");
  const payload = {
    uid,
    businessName,
    phone,
    businessType,
    status: "pending",
    updatedAt: serverTimestamp()
  };
  if (existing.exists()) {
    await updateDoc(requestRef, payload);
  } else {
    await setDoc(requestRef, { ...payload, createdAt: serverTimestamp() });
  }
}
