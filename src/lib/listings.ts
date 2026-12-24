import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
  type QueryDocumentSnapshot,
  type DocumentData
} from "firebase/firestore";
import { auth, db } from "./firebase";
import { collections } from "./collections";
import type { ProductListing } from "../types/marketplace";
import { marketplaceCategories } from "../data/categories";

const PAGE_SIZE = 24;
const CACHE_TTL = 5 * 60 * 1000;

type CloudinarySignature = {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  publicId: string;
  signature: string;
};

export function getCachedActiveListings(countryCode = "NG"): ProductListing[] | null {
  try {
    const raw = localStorage.getItem(`sunnet-listings-${countryCode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt: number; items: ProductListing[] };
    if (!Array.isArray(parsed.items) || Date.now() - parsed.savedAt > CACHE_TTL) return null;
    return parsed.items;
  } catch { return null; }
}

function mapListing(snapshot: QueryDocumentSnapshot<DocumentData>): ProductListing {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    sellerUid: String(data.sellerUid ?? ""),
    title: String(data.title ?? ""),
    description: String(data.description ?? ""),
    categoryId: String(data.categoryId ?? "other"),
    price: {
      amountMinor: Number(data.price?.amountMinor ?? 0),
      currency: String(data.price?.currency ?? "NGN")
    },
    inventoryCount: Math.max(0, Number(data.inventoryCount ?? 0)),
    condition: data.condition === "used" || data.condition === "refurbished" ? data.condition : "new",
    imageUrls: Array.isArray(data.imageUrls) ? data.imageUrls.filter((url: unknown) => typeof url === "string") : [],
    status: data.status,
    countryCode: String(data.countryCode ?? "NG"),
    city: String(data.city ?? ""),
    createdAt: typeof data.createdAt === "string" ? data.createdAt : data.createdAt?.toDate?.().toISOString?.() ?? "",
    updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : data.updatedAt?.toDate?.().toISOString?.() ?? ""
  };
}

/**
 * Fetch a bounded set of active listings. Search/category filtering is performed
 * locally over this result until dedicated search indexing is introduced.
 */
export async function getActiveListings(options: {
  countryCode?: string;
  categoryId?: string;
  searchTerm?: string;
} = {}): Promise<ProductListing[]> {
  if (!db) return [];

  const countryCode = options.countryCode ?? "NG";
  const listingsQuery = query(
    collection(db, collections.listings),
    where("status", "==", "active"),
    where("countryCode", "==", countryCode),
    orderBy("createdAt", "desc"),
    limit(PAGE_SIZE)
  );

  const snapshot = await getDocs(listingsQuery);
  const term = options.searchTerm?.trim().toLocaleLowerCase();

  const items = snapshot.docs
    .map(mapListing)
    .filter((listing) => !options.categoryId || listing.categoryId === options.categoryId)
    .filter((listing) => !term || [listing.title, listing.description, listing.city, listing.categoryId]
      .some((value) => value.toLocaleLowerCase().includes(term)));
  if (!options.categoryId && !term) {
    try { localStorage.setItem(`sunnet-listings-${countryCode}`, JSON.stringify({ savedAt: Date.now(), items })); } catch { /* Storage may be unavailable or full. */ }
  }
  return items;
}

export interface CreateListingInput {
  title: string; description: string; categoryId: string; priceAmountMinor: number;
  inventoryCount: number; condition: "new" | "used" | "refurbished"; city: string; images: File[]; countryCode: string; currency: string;
}

async function uploadListingImage(uid: string, file: File): Promise<string> {
  if (!auth?.currentUser || auth.currentUser.uid !== uid) {
    throw new Error("Your seller session has expired. Sign in again.");
  }

  const token = await auth.currentUser.getIdToken();
  const signatureResponse = await fetch("/api/listing-image-signature", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` }
  });
  const signatureData = await signatureResponse.json().catch(() => ({}));
  if (!signatureResponse.ok) throw new Error(signatureData.error || "Could not prepare your listing image upload.");
  const signed = signatureData as CloudinarySignature;

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", signed.apiKey);
  form.append("timestamp", String(signed.timestamp));
  form.append("folder", signed.folder);
  form.append("public_id", signed.publicId);
  form.append("signature", signed.signature);

  const uploadResponse = await fetch(
    `https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`,
    { method: "POST", body: form }
  );
  const uploadData = await uploadResponse.json().catch(() => ({}));
  if (!uploadResponse.ok) throw new Error(uploadData.error?.message || "A listing image could not be uploaded.");
  if (typeof uploadData.secure_url !== "string") throw new Error("The image service did not return a secure image URL.");
  return uploadData.secure_url as string;
}

export async function createProductListing(uid: string, input: CreateListingInput): Promise<string> {
  if (!db) throw new Error("SUNNET database is not connected.");
  const seller = await getDoc(doc(db, "users", uid));
  if (!seller.exists() || seller.data().sellerVerification !== "verified" || seller.data().status !== "active") {
    throw new Error("Seller verification is required before submitting product listings.");
  }
  if (!marketplaceCategories.some(category => category.id === input.categoryId)) throw new Error("Choose a valid category.");
  if (!/^[A-Z]{2}$/.test(input.countryCode) || !/^[A-Z]{3}$/.test(input.currency)) throw new Error("Choose a valid marketplace country and currency.");
  if (String(seller.data().countryCode ?? "NG") !== input.countryCode) throw new Error("Your account country changed. Refresh and try again.");
  if (!Number.isSafeInteger(input.priceAmountMinor) || input.priceAmountMinor < 1) throw new Error("Enter a valid product price.");
  if (!Number.isSafeInteger(input.inventoryCount) || input.inventoryCount < 1) throw new Error("Enter a valid stock quantity.");
  if (input.images.length < 1 || input.images.length > 5) throw new Error("Upload between 1 and 5 product images.");

  const imageUrls: string[] = [];
  for (const file of input.images) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Only JPEG, PNG and WebP images are allowed.");
    if (file.size > 5 * 1024 * 1024) throw new Error("Each image must be 5 MB or smaller.");
    imageUrls.push(await uploadListingImage(uid, file));
  }

  const created = await addDoc(collection(db, collections.listings), {
    sellerUid: uid, title: input.title.trim(), description: input.description.trim(), categoryId: input.categoryId,
    price: { amountMinor: input.priceAmountMinor, currency: input.currency }, inventoryCount: input.inventoryCount,
    condition: input.condition, imageUrls, status: "pending_review", countryCode: input.countryCode, currency: input.currency, city: input.city.trim(),
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  return created.id;
}
