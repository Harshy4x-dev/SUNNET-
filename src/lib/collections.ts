/** Centralized Firestore collection names to avoid string drift across features. */
export const collections = {
  users: "users",
  listings: "listings",
  categories: "categories",
  orders: "orders",
  wallets: "wallets",
  walletLedger: "walletLedger",
  adCampaigns: "adCampaigns",
  auctions: "auctions",
  auctionBids: "auctionBids",
  reports: "reports",
  supportTickets: "supportTickets",
  platformSettings: "platformSettings",
  sellerStores: "sellerStores",
  discoverPosts: "discoverPosts",
  productQuestions: "productQuestions",
  priceAlerts: "priceAlerts",
  savedCollections: "savedCollections",
  groupDeals: "groupDeals",
  groupDealParticipants: "groupDealParticipants",
  rewardAccounts: "rewardAccounts",
  rewardEvents: "rewardEvents",
  sellerFollows: "sellerFollows",
  productReviews: "productReviews",
  deliveryPartners: "deliveryPartners",
  deliveryJobs: "deliveryJobs",
  marketNotifications: "marketNotifications",
  marketInsights: "marketInsights",
  flashDeals: "flashDeals",
  discountCodes: "discountCodes",
  productViews: "productViews",
  cartReminders: "cartReminders",
  productReports: "productReports"
} as const;

/** Nigeria launch defaults. Fee calculation must be server-authoritative before checkout. */
export const launchDefaults = {
  countryCode: "NG",
  currency: "NGN",
  sellerCommissionBasisPoints: 200,
  buyerServiceFeeBasisPoints: 100,
  advertisingPackages: [
    { days: 1, amountMinor: 50_000 },
    { days: 3, amountMinor: 120_000 },
    { days: 7, amountMinor: 250_000 },
    { days: 14, amountMinor: 400_000 },
    { days: 30, amountMinor: 650_000 }
  ]
} as const;
