import { collection, doc, getDoc, getDocs, runTransaction, serverTimestamp, setDoc, deleteDoc } from "firebase/firestore";
import { db } from "./firebase";
import type { ProductListing } from "../types/marketplace";

export interface CartItem { listingId: string; quantity: number; product: ProductListing; }

function mapProduct(id: string, data: Record<string, any>): ProductListing {
  return { id, sellerUid: String(data.sellerUid ?? ""), title: String(data.title ?? ""), description: String(data.description ?? ""),
    categoryId: String(data.categoryId ?? "other"), price: { amountMinor: Number(data.price?.amountMinor ?? 0), currency: String(data.price?.currency ?? "NGN") },
    inventoryCount: Number(data.inventoryCount ?? 0), condition: data.condition === "used" || data.condition === "refurbished" ? data.condition : "new",
    imageUrls: Array.isArray(data.imageUrls) ? data.imageUrls : [], status: data.status, countryCode: String(data.countryCode ?? "NG"),
    city: String(data.city ?? ""), createdAt: "", updatedAt: "" };
}

export async function getCartItems(uid: string): Promise<CartItem[]> {
  if (!db) throw new Error("SUNNET database is not connected.");
  const snap = await getDocs(collection(db, "carts", uid, "items"));
  const rows = await Promise.all(snap.docs.map(async item => {
    const listing = await getDoc(doc(db!, "listings", item.id));
    if (!listing.exists() || listing.data().status !== "active") return null;
    return { listingId: item.id, quantity: Number(item.data().quantity ?? 1), product: mapProduct(listing.id, listing.data()) };
  }));
  return rows.filter((row): row is CartItem => row !== null);
}

export async function addToCart(uid: string, listingId: string, amount = 1): Promise<void> {
  if (!db) throw new Error("SUNNET database is not connected.");
  const listingRef = doc(db, "listings", listingId), itemRef = doc(db, "carts", uid, "items", listingId);
  await runTransaction(db, async transaction => {
    const [listing, current] = await Promise.all([transaction.get(listingRef), transaction.get(itemRef)]);
    if (!listing.exists() || listing.data().status !== "active") throw new Error("This product is no longer available.");
    const available = Number(listing.data().inventoryCount ?? 0);
    const quantity = Number(current.data()?.quantity ?? 0) + amount;
    if (!Number.isSafeInteger(amount) || amount < 1 || quantity > Math.min(99, available)) throw new Error("Requested quantity exceeds available stock.");
    transaction.set(itemRef, { listingId, quantity, updatedAt: serverTimestamp() });
  });
}

export async function setCartQuantity(uid: string, listingId: string, quantity: number): Promise<void> {
  if (!db) throw new Error("SUNNET database is not connected.");
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) throw new Error("Choose a quantity from 1 to 99.");
  const listing = await getDoc(doc(db, "listings", listingId));
  if (!listing.exists() || listing.data().status !== "active" || quantity > Number(listing.data().inventoryCount ?? 0)) throw new Error("That quantity is no longer available.");
  await setDoc(doc(db, "carts", uid, "items", listingId), { listingId, quantity, updatedAt: serverTimestamp() });
}

export async function removeFromCart(uid: string, listingId: string): Promise<void> {
  if (!db) throw new Error("SUNNET database is not connected.");
  await deleteDoc(doc(db, "carts", uid, "items", listingId));
}
