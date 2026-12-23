/** Shared contracts for the SUNNET expansion. Prices use integer minor units. */
import type { Money, ProductListing } from "./marketplace";

export interface SellerStore {
  sellerUid: string; slug: string; name: string; description: string;
  logoUrl?: string; bannerUrl?: string; countryCode: string; city?: string;
  socialLinks?: Record<string,string>; followerCount: number; isPublished: boolean;
  createdAt: string; updatedAt: string;
}
export interface DiscoverPost {
  id: string; sellerUid: string; listingId?: string; caption: string;
  mediaUrl: string; mediaType: "image" | "video"; countryCode: string;
  status: "pending_review" | "active" | "rejected"; likeCount: number;
  createdAt: string;
}
export interface ProductQuestion {
  id: string; listingId: string; buyerUid: string; sellerUid: string;
  question: string; answer?: string; status: "open" | "answered" | "hidden";
  createdAt: string; answeredAt?: string;
}
export interface PriceAlert {
  id: string; uid: string; listingId: string; targetAmountMinor?: number;
  lastKnownAmountMinor: number; active: boolean; createdAt: string;
}
export interface SavedCollection {
  id: string; uid: string; name: string; listingIds: string[]; createdAt: string;
}
export interface GroupDeal {
  id: string; listingId: string; sellerUid: string; title: string;
  unitPrice: Money; minimumParticipants: number; maximumParticipants: number;
  participantCount: number; startsAt: string; endsAt: string;
  status: "draft" | "open" | "successful" | "expired" | "cancelled";
}
export interface GroupDealParticipant {
  id: string; dealId: string; uid: string; quantity: number;
  status: "reserved" | "paid" | "cancelled"; joinedAt: string;
}
export interface RewardAccount {
  uid: string; pointsBalance: number; lifetimePoints: number; updatedAt: string;
}
export interface RewardEvent {
  id: string; uid: string; points: number;
  reason: "purchase" | "review" | "referral" | "campaign" | "adjustment";
  referenceId: string; status: "pending" | "confirmed" | "reversed";
  createdAt: string;
}
export interface SellerFollow {
  id: string; followerUid: string; sellerUid: string; createdAt: string;
}
export interface ProductReview {
  id: string; listingId: string; orderId: string; buyerUid: string;
  sellerUid: string; rating: number; body: string; verifiedPurchase: true;
  createdAt: string;
}
export interface DeliveryPartner {
  id: string; name: string; countryCode: string; serviceAreas: string[];
  contactPhone?: string; status: "pending" | "active" | "suspended";
}
export interface DeliveryJob {
  id: string; orderId: string; partnerId?: string; buyerUid: string;
  sellerUid: string; status: "awaiting_assignment" | "assigned" | "picked_up" | "in_transit" | "delivered" | "failed";
  trackingCode: string; events: Array<{status:string; note?:string; at:string}>;
}
export interface SupportCase {
  id: string; orderId?: string; openedBy: string; subject: string;
  description: string; status: "open" | "in_review" | "resolved" | "closed";
  priority: "normal" | "high"; createdAt: string; updatedAt: string;
}
export interface MarketplaceNotification {
  id: string; uid: string; type: string; title: string; body: string;
  href?: string; readAt?: string; createdAt: string;
}
export interface MarketInsight {
  id: string; countryCode: string; categoryId: string; period: string;
  viewCount: number; searchCount: number; orderCount: number;
  medianPriceMinor?: number;
}
export interface ProductCompareItem { listing: ProductListing; addedAt: string; }
