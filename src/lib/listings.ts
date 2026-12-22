import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  where,
  type QueryDocumentSnapshot,
  type DocumentData
} from "firebase/firestore";
import { db } from "./firebase";
import { collections } from "./collections";
import type { ProductListing } from "../types/marketplace";

const PAGE_SIZE = 60;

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

  return snapshot.docs
    .map(mapListing)
    .filter((listing) => !options.categoryId || listing.categoryId === options.categoryId)
    .filter((listing) => !term || [listing.title, listing.description, listing.city, listing.categoryId]
      .some((value) => value.toLocaleLowerCase().includes(term)));
}
