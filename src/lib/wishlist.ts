import { collection, deleteDoc, doc, getDocs, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";

export async function getWishlistIds(uid: string): Promise<string[]> {
  if (!db) throw new Error("SUNNET database is not connected.");
  const snapshot = await getDocs(collection(db, "wishlists", uid, "items"));
  return snapshot.docs.map(item => item.id);
}

export async function toggleWishlist(uid: string, listingId: string, currentlySaved: boolean): Promise<void> {
  if (!db) throw new Error("SUNNET database is not connected.");
  const listing = await getDoc(doc(db, "listings", listingId));
  if (!listing.exists() || listing.data().status !== "active") throw new Error("This product is no longer available.");
  const item = doc(db, "wishlists", uid, "items", listingId);
  if (currentlySaved) await deleteDoc(item);
  else await setDoc(item, { listingId, createdAt: serverTimestamp() });
}
