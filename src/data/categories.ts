export interface MarketplaceCategory {
  id: string;
  name: string;
  description: string;
  symbol: string;
}

export const marketplaceCategories: MarketplaceCategory[] = [
  { id: "phones-electronics", name: "Phones & electronics", description: "Devices, accessories and smart tech", symbol: "◈" },
  { id: "fashion", name: "Fashion", description: "Style, footwear and accessories", symbol: "✳" },
  { id: "home-living", name: "Home & living", description: "Furniture, decor and essentials", symbol: "⌂" },
  { id: "vehicles", name: "Vehicles", description: "Cars, bikes and vehicle accessories", symbol: "↗" },
  { id: "computers", name: "Computers", description: "Laptops, components and office tech", symbol: "▦" },
  { id: "beauty-care", name: "Beauty & care", description: "Beauty and personal care products", symbol: "✧" },
  { id: "food-groceries", name: "Food & groceries", description: "Everyday essentials and fresh finds", symbol: "❋" },
  { id: "sports-outdoors", name: "Sports & outdoors", description: "Fitness, recreation and adventure", symbol: "◎" },
  { id: "property", name: "Property", description: "Homes, land and commercial spaces", symbol: "⌂" },
  { id: "jobs-services", name: "Jobs & services", description: "Professional services and opportunities", symbol: "✦" },
  { id: "baby-kids", name: "Baby & kids", description: "Children's clothing, toys and essentials", symbol: "♡" },
  { id: "health-personal", name: "Health & personal", description: "Everyday health and personal essentials", symbol: "＋" },
  { id: "books-stationery", name: "Books & stationery", description: "Books, learning and office supplies", symbol: "▤" },
  { id: "industrial-equipment", name: "Industrial & equipment", description: "Tools, machinery and business supplies", symbol: "⚙" },
  { id: "agriculture", name: "Agriculture", description: "Farm produce, tools and equipment", symbol: "❋" },
  { id: "other", name: "Other categories", description: "More discoveries from SUNNET sellers", symbol: "＋" }
];

export const categoryById = (id: string) =>
  marketplaceCategories.find((category) => category.id === id);
