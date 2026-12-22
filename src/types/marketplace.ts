/** SUNNET domain contracts. Keep prices stored as integer minor units (kobo) to avoid float errors. */
export type CountryCode = "NG" | string;
export type CurrencyCode = "NGN" | string;
export type AccountRole = "buyer" | "seller" | "admin";
export type AccountStatus = "pending" | "active" | "suspended";
export type VerificationStatus = "unverified" | "pending" | "verified" | "rejected";
export type ListingStatus = "draft" | "pending_review" | "active" | "rejected" | "sold" | "archived";
export type OrderStatus = "awaiting_payment" | "paid" | "processing" | "shipped" | "delivered" | "cancelled" | "disputed";
export type PaymentStatus = "initiated" | "pending" | "successful" | "failed" | "refunded";

export interface Money {
  amountMinor: number;
  currency: CurrencyCode;
}

export interface GeoAddress {
  countryCode: CountryCode;
  countryName: string;
  stateOrRegion: string;
  city: string;
  addressLine?: string;
  postalCode?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: AccountRole;
  status: AccountStatus;
  emailVerified: boolean;
  phoneNumber?: string;
  countryCode: CountryCode;
  defaultAddress?: GeoAddress;
  sellerVerification: VerificationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ProductListing {
  id: string;
  sellerUid: string;
  title: string;
  description: string;
  categoryId: string;
  price: Money;
  inventoryCount: number;
  condition: "new" | "used" | "refurbished";
  imageUrls: string[];
  status: ListingStatus;
  countryCode: CountryCode;
  city: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceOrder {
  id: string;
  buyerUid: string;
  sellerUid: string;
  listingId: string;
  quantity: number;
  itemSubtotal: Money;
  buyerServiceFee: Money;
  sellerCommission: Money;
  totalDue: Money;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  countryCode: CountryCode;
  createdAt: string;
  updatedAt: string;
}

export interface WalletLedgerEntry {
  id: string;
  ownerUid: string;
  type: "sale_credit" | "commission" | "withdrawal" | "refund" | "adjustment";
  amount: Money;
  referenceId: string;
  status: "pending" | "posted" | "reversed";
  createdAt: string;
}

export interface AdCampaign {
  id: string;
  sellerUid: string;
  listingId?: string;
  packageDays: 1 | 3 | 7 | 14 | 30;
  price: Money;
  status: "draft" | "pending_payment" | "scheduled" | "active" | "completed" | "cancelled";
  startsAt?: string;
  endsAt?: string;
  createdAt: string;
}

export interface AuctionListing extends ProductListing {
  auction: {
    startsAt: string;
    endsAt: string;
    startingBid: Money;
    reservePrice?: Money;
    currentBid?: Money;
    bidCount: number;
    vipOnly: boolean;
    status: "scheduled" | "live" | "ended" | "cancelled";
  };
}
