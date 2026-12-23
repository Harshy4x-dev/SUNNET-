export interface MarketplaceCategory {
  id: string;
  name: string;
  description: string;
  icon: string;
}

export const marketplaceCategories: MarketplaceCategory[] = [
  { id: "phones-electronics", name: "Phones & electronics", description: "Devices, accessories and smart tech", icon: "◈" },
  { id: "fashion", name: "Fashion", description: "Style, footwear and accessories", icon: "✳" },
  { id: "home-living", name: "Home & living", description: "Furniture, decor and essentials", icon: "⌂" },
  { id: "vehicles", name: "Vehicles", description: "Cars, bikes and vehicle accessories", icon: "↗" },
  { id: "computers", name: "Computers", description: "Laptops, components and office tech", icon: "▦" },
  { id: "beauty-care", name: "Beauty & care", description: "Beauty and personal care products", icon: "✧" },
  { id: "food-groceries", name: "Food & groceries", description: "Everyday essentials and fresh finds", icon: "❋" },
  { id: "sports-outdoors", name: "Sports & outdoors", description: "Fitness, recreation and adventure", icon: "◎" },
  { id: "property", name: "Property", description: "Homes, land and commercial spaces", icon: "⌂" },
  { id: "jobs-services", name: "Jobs & services", description: "Professional services and opportunities", icon: "✦" },
  { id: "baby-kids", name: "Baby & kids", description: "Children's clothing, toys and essentials", icon: "♡" },
  { id: "health-personal", name: "Health & personal", description: "Everyday health and personal essentials", icon: "＋" },
  { id: "books-stationery", name: "Books & stationery", description: "Books, learning and office supplies", icon: "▤" },
  { id: "industrial-equipment", name: "Industrial & equipment", description: "Tools, machinery and business supplies", icon: "⚙" },
  { id: "agriculture", name: "Agriculture", description: "Farm produce, tools and equipment", icon: "❋" },
  { id: "other", name: "Other categories", description: "More discoveries from SUNNET sellers", icon: "＋" }
];

export const categoryById = (id: string) =>
  marketplaceCategories.find((category) => category.id === id);
