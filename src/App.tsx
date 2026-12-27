const SunnetAI = lazy(() => import("./components/SunnetAI"));
const AdminDashboard = lazy(() => import("./components/AdminDashboard"));
const WalletPanel = lazy(() => import("./components/WalletPanel"));
const ProfilePanel = lazy(() => import("./components/ProfilePanel"));
const OrderHub = lazy(() => import("./components/OrderHub"));
const AdsStudio = lazy(() => import("./components/AdsStudio"));
import { lazy, Suspense, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, Search, ShoppingBag, Heart, Plus, Minus, Trash2, Store, Megaphone, Globe2, Menu, X, Sun, Moon, ShieldCheck, Truck, Sparkles, UserRound, LogOut, Eye, EyeOff, Smartphone, Shirt, Armchair, CarFront, Laptop, Apple, Dumbbell, Building2, BriefcaseBusiness, Baby, HeartPulse, BookOpen, Factory, Sprout, Shapes, Wallet } from "lucide-react";
import { firebaseConfigured, auth, authPersistenceReady } from "./lib/firebase";
import { ensureUserProfile, savePreferredCountry } from "./lib/profiles";
import { submitSellerVerification } from "./lib/sellerVerification";
import { getSellerProfile } from "./lib/profiles";
import { createProductListing, getActiveListings, getCachedActiveListings } from "./lib/listings";
import { addToCart, getCartItems, removeFromCart, setCartQuantity, type CartItem } from "./lib/cart";
import { getWishlistIds, toggleWishlist } from "./lib/wishlist";
import type { ProductListing } from "./types/marketplace";
import { marketplaceCategories } from "./data/categories";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, onAuthStateChanged, signOut, reload, type User } from "firebase/auth";

const categoryIcons = {
  "phones-electronics": Smartphone, fashion: Shirt, "home-living": Armchair,
  vehicles: CarFront, computers: Laptop, "beauty-care": Sparkles,
  "food-groceries": Apple, "sports-outdoors": Dumbbell, property: Building2,
  "jobs-services": BriefcaseBusiness, "baby-kids": Baby, "health-personal": HeartPulse,
  "books-stationery": BookOpen, "industrial-equipment": Factory, agriculture: Sprout, other: Shapes
};
const categories = marketplaceCategories.map(({ name, description, id }) => [name, description, id] as const);
const countryCodes = ["AD","AE","AF","AG","AI","AL","AM","AO","AQ","AR","AS","AT","AU","AW","AX","AZ","BA","BB","BD","BE","BF","BG","BH","BI","BJ","BL","BM","BN","BO","BQ","BR","BS","BT","BV","BW","BY","BZ","CA","CC","CD","CF","CG","CH","CI","CK","CL","CM","CN","CO","CR","CU","CV","CW","CX","CY","CZ","DE","DJ","DK","DM","DO","DZ","EC","EE","EG","EH","ER","ES","ET","FI","FJ","FK","FM","FO","FR","GA","GB","GD","GE","GF","GG","GH","GI","GL","GM","GN","GP","GQ","GR","GS","GT","GU","GW","GY","HK","HM","HN","HR","HT","HU","ID","IE","IL","IM","IN","IO","IQ","IR","IS","IT","JE","JM","JO","JP","KE","KG","KH","KI","KM","KN","KP","KR","KW","KY","KZ","LA","LB","LC","LI","LK","LR","LS","LT","LU","LV","LY","MA","MC","MD","ME","MF","MG","MH","MK","ML","MM","MN","MO","MP","MQ","MR","MS","MT","MU","MV","MW","MX","MY","MZ","NA","NC","NE","NF","NG","NI","NL","NO","NP","NR","NU","NZ","OM","PA","PE","PF","PG","PH","PK","PL","PM","PN","PR","PS","PT","PW","PY","QA","RE","RO","RS","RU","RW","SA","SB","SC","SD","SE","SG","SH","SI","SJ","SK","SL","SM","SN","SO","SR","SS","ST","SV","SX","SY","SZ","TC","TD","TF","TG","TH","TJ","TK","TL","TM","TN","TO","TR","TT","TV","TW","TZ","UA","UG","UM","US","UY","UZ","VA","VC","VE","VG","VI","VN","VU","WF","WS","YE","YT","ZA","ZM","ZW"];
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const countryCurrencies: Record<string,string> = {"NG":"NGN","US":"USD","GB":"GBP","CA":"CAD","AU":"AUD","NZ":"NZD","EU":"EUR","DE":"EUR","FR":"EUR","IT":"EUR","ES":"EUR","NL":"EUR","IE":"EUR","PT":"EUR","BE":"EUR","AT":"EUR","FI":"EUR","GR":"EUR","KE":"KES","GH":"GHS","ZA":"ZAR","UG":"UGX","TZ":"TZS","RW":"RWF","ZM":"ZMW","BW":"BWP","EG":"EGP","MA":"MAD","IN":"INR","JP":"JPY","CN":"CNY","HK":"HKD","SG":"SGD","AE":"AED","SA":"SAR","TR":"TRY","BR":"BRL","MX":"MXN","CH":"CHF","SE":"SEK","NO":"NOK","DK":"DKK","PL":"PLN"};
const currencyForCountry = (code: string) => countryCurrencies[code] ?? "USD";
const moneyFormat = (amountMinor: number, currency: string) => new Intl.NumberFormat(undefined,{style:"currency",currency,maximumFractionDigits:currency==="JPY"?0:2}).format(amountMinor/100);
const countries = countryCodes.map(code => ({ code, name: countryNames.of(code) ?? code })).sort((a,b) => a.name.localeCompare(b.name));


function App() {
  const [dark, setDark] = useState(() => { const saved = localStorage.getItem("sunnet-theme"); return saved ? saved !== "light" : !window.matchMedia("(prefers-color-scheme: light)").matches; });
  const [showSplash, setShowSplash] = useState(true);
  const [countryCode, setCountryCode] = useState(() => localStorage.getItem("sunnet-country") || "NG");
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [passportStep, setPassportStep] = useState<1 | 2>(1);
  const [passportRegion, setPassportRegion] = useState("all");
  const [countryDraft, setCountryDraft] = useState(() => localStorage.getItem("sunnet-country") || "NG");
  const [countrySearch, setCountrySearch] = useState("");
  const [detectedCountry, setDetectedCountry] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountTab, setAccountTab] = useState<"overview" | "orders" | "wallet" | "wishlist" | "selling">("overview");
  const [page, setPage] = useState(() => window.location.hash === "#/account" ? "account" : window.location.hash === "#/profile" ? "profile" : window.location.hash === "#/seller-verification" ? "seller-verification" : window.location.hash === "#/admin" ? "admin" : window.location.hash === "#/ai" ? "ai" : window.location.hash === "#/marketplace" || window.location.hash === "#home" ? "home" : "landing");
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("");
  const [products, setProducts] = useState<ProductListing[]>([]);
  const [productsBusy, setProductsBusy] = useState(true);
  const [productsError, setProductsError] = useState("");
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [quickViewProduct, setQuickViewProduct] = useState<ProductListing | null>(null);
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => { try { const saved = JSON.parse(localStorage.getItem("sunnet-recently-viewed") || "[]"); return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string").slice(0,8) : []; } catch { return []; } });
  const [compareIds, setCompareIds] = useState<string[]>(() => { try { const saved = JSON.parse(localStorage.getItem("sunnet-compare") || "[]"); return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === "string").slice(0,3) : []; } catch { return []; } });
  const [shoppingBusy, setShoppingBusy] = useState(false);
  const [shoppingMessage, setShoppingMessage] = useState("");
  const [shoppingError, setShoppingError] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"wallet" | "cash_on_delivery" | "bank_transfer">("wallet");
  const [transferDetails, setTransferDetails] = useState<{bankName:string;accountName:string;accountNumber:string;instructions:string;reference:string;amountMinor:number}|null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
    const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpResendBusy, setOtpResendBusy] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpMessage, setOtpMessage] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [sellerVerified, setSellerVerified] = useState(false);
  const [listingTitle, setListingTitle] = useState("");
  const [listingDescription, setListingDescription] = useState("");
  const [listingCategory, setListingCategory] = useState(marketplaceCategories[0]?.id ?? "other");
  const [listingPrice, setListingPrice] = useState("");
  const [listingStock, setListingStock] = useState("1");
  const [listingCondition, setListingCondition] = useState<"new" | "used" | "refurbished">("new");
  const [listingCity, setListingCity] = useState("");
  const [listingImages, setListingImages] = useState<FileList | null>(null);
  const [listingMessage, setListingMessage] = useState("");
  const [listingError, setListingError] = useState("");
  const [listingBusy, setListingBusy] = useState(false);
  const [businessName, setBusinessName] = useState("");
  const [businessPhone, setBusinessPhone] = useState("");
  const [businessType, setBusinessType] = useState("");
  const [verificationMessage, setVerificationMessage] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [isSunnetAdmin, setIsSunnetAdmin] = useState(false);
  const [adminQueue, setAdminQueue] = useState<{ sellers: Array<Record<string, unknown> & {id:string}>; listings: Array<Record<string, unknown> & {id:string}> }>({ sellers: [], listings: [] });
  const [adminMessage, setAdminMessage] = useState("");
  const [adminError, setAdminError] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);

  useEffect(() => {
    const syncPage = () => setPage(window.location.hash === "#/account" ? "account" : window.location.hash === "#/profile" ? "profile" : window.location.hash === "#/seller-verification" ? "seller-verification" : window.location.hash === "#/admin" ? "admin" : window.location.hash === "#/ai" ? "ai" : window.location.hash === "#/marketplace" || window.location.hash === "#home" ? "home" : "landing");
    window.addEventListener("hashchange", syncPage);
    return () => window.removeEventListener("hashchange", syncPage);
  }, []);

  useEffect(() => {
    const splashTimer = window.setTimeout(() => setShowSplash(false), 400);
    return () => window.clearTimeout(splashTimer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("sunnet-theme", dark ? "dark" : "light");
  }, [dark]);

  useEffect(() => {
    let mounted = true;
    const cached = getCachedActiveListings(countryCode);
    if (cached) { setProducts(cached); setProductsBusy(false); }
    else setProductsBusy(true);
    setProductsError("");
    getActiveListings({ countryCode }).then(items => { if (mounted) setProducts(items); })
      .catch(() => { if (mounted) setProductsError("Products could not be loaded right now. Please try again."); })
      .finally(() => { if (mounted) setProductsBusy(false); });
    return () => { mounted = false; };
  }, [countryCode]);

  const chooseCountry = async () => {
    localStorage.setItem("sunnet-country", countryDraft);
    setCountryCode(countryDraft);
    setCountryPickerOpen(false);
    setPassportStep(1);
    if (user?.emailVerified) {
      try { await savePreferredCountry(user.uid, countryDraft, countries.find(country => country.code === countryDraft)?.name ?? countryDraft); }
      catch { setShoppingError("Your country is saved on this device, but your account preference could not sync."); }
    }
  };
  const selectedCountry = countries.find(country => country.code === countryCode)?.name ?? "Select country";
  const countryDialCodes: Record<string,string> = {NG:"234",GH:"233",KE:"254",ZA:"27",EG:"20",TZ:"255",UG:"256",ET:"251",RW:"250",SN:"221",CI:"225",CM:"237",MA:"212",DZ:"213",TN:"216",ZM:"260",ZW:"263",BW:"267",NA:"264",AO:"244",MZ:"258",GB:"44",FR:"33",DE:"49",ES:"34",IT:"39",NL:"31",IE:"353",PT:"351",US:"1",CA:"1",BR:"55",MX:"52",AR:"54",CO:"57",AE:"971",SA:"966",QA:"974",TR:"90",IN:"91",PK:"92",BD:"880",CN:"86",JP:"81",KR:"82",SG:"65",MY:"60",ID:"62",PH:"63",AU:"61",NZ:"64"};
  const countryRegion = (code: string) => ["NG","GH","KE","ZA","EG","TZ","UG","ET","RW","SN","CI","CM","MA","DZ","TN","ZM","ZW","BW","NA","AO","MZ"].includes(code) ? "a" : ["GB","FR","DE","ES","IT","NL","IE","PT"].includes(code) ? "e" : ["US","CA","BR","MX","AR","CO"].includes(code) ? "m" : ["AE","SA","QA","TR","IN","PK","BD","CN","JP","KR","SG","MY","ID","PH"].includes(code) ? "s" : ["AU","NZ"].includes(code) ? "o" : "all";
  const normalizedCountryQuery = countrySearch.trim().toLowerCase().replace(/^\\+/, "");
  const filteredCountries = countries.filter(country => (passportRegion === "all" || countryRegion(country.code) === passportRegion) && (!normalizedCountryQuery || `${country.name} ${country.code} ${countryDialCodes[country.code] ?? ""}`.toLowerCase().includes(normalizedCountryQuery))).slice(0, 60);
  const featuredCountries = ["NG","GH","KE","ZA","GB","US"].map(code => countries.find(country => country.code === code)).filter((country): country is {code:string;name:string} => Boolean(country));
  const countryFlag = (code: string) => String.fromCodePoint(...code.split("").map(char => 127397 + char.charCodeAt(0)));
  const openPassport = () => { setCountryDraft(countryCode); setCountrySearch(""); setPassportRegion("all"); setPassportStep(1); setCountryPickerOpen(true); };
  const continueFromPassport = async () => { await chooseCountry(); if (!user) { setAuthMode("login"); openPage("account"); } };

  useEffect(() => {
    const region = (navigator.language || "").split("-")[1]?.toUpperCase();
    if (region && countries.some(country => country.code === region)) setDetectedCountry(region);
  }, []);

  useEffect(() => {
    const activeAuth = auth;
    if (!activeAuth) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    authPersistenceReady.then(() => {
      if (!active) return;
      unsubscribe = onAuthStateChanged(activeAuth, (nextUser) => {
        setUser(nextUser);
        setIsSunnetAdmin(false);
        if (nextUser?.emailVerified) {
          loadAdminQueue(nextUser);
          getSellerProfile(nextUser.uid).then(profile => {
            if (active) setSellerVerified(profile?.sellerVerification === "verified");
          }).catch(() => { if (active) setSellerVerified(false); });
        } else {
          setSellerVerified(false);
        }
      });
    });
    return () => { active = false; unsubscribe?.(); };
  }, []);

  const loadAdminQueue = async (activeUser: User) => {
    setAdminError("");
    try {
      const token = await activeUser.getIdToken();
      const response = await fetch("/api/admin/queue", { headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json();
      if (!response.ok) { setIsSunnetAdmin(false); return; }
      setIsSunnetAdmin(true);
      setAdminQueue({ sellers: data.sellers ?? [], listings: data.listings ?? [] });
    } catch { setAdminError("Could not connect to the moderation service."); }
  };

  const moderateSubmission = async (target: "seller" | "listing", id: string, decision: "approve" | "reject") => {
    if (!user) return;
    const reason = decision === "reject" ? window.prompt("Reason for rejection (required):")?.trim() ?? "" : "";
    if (decision === "reject" && !reason) return;
    setAdminBusy(true); setAdminError(""); setAdminMessage("");
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/admin/moderate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ target, id, decision, reason })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Moderation action failed.");
      setAdminMessage(`${target === "seller" ? "Seller application" : "Product listing"} ${decision === "approve" ? "approved" : "rejected"}.`);
      await loadAdminQueue(user);
    } catch (error) { setAdminError(error instanceof Error ? error.message : "Moderation action failed."); }
    finally { setAdminBusy(false); }
  };

  useEffect(() => {
    if (!user?.emailVerified) { setCartItems([]); setWishlistIds([]); return; }
    let active = true;
    Promise.all([getCartItems(user.uid), getWishlistIds(user.uid)]).then(([cart, wishlist]) => {
      if (active) { setCartItems(cart); setWishlistIds(wishlist); }
    }).catch(() => { if (active) setShoppingError("Your saved shopping data could not be loaded."); });
    return () => { active = false; };
  }, [user?.uid, user?.emailVerified]);

  const refreshShoppingData = async (uid: string) => {
    const [cart, wishlist] = await Promise.all([getCartItems(uid), getWishlistIds(uid)]);
    setCartItems(cart); setWishlistIds(wishlist);
  };
  const addProduct = async (listingId: string) => {
    if (!user) { setAuthMode("login"); setShoppingMessage("Log in or create an account to add products to your cart."); openPage("account"); return; }
    const selectedProduct = products.find(product => product.id === listingId);
    if (selectedProduct && selectedProduct.countryCode !== countryCode) { setShoppingError("This product belongs to another country marketplace. Change your country to shop there."); return; }
    if (selectedProduct && cartItems.some(item => item.product.price.currency !== selectedProduct.price.currency)) { setShoppingError("Keep your cart in one currency. Complete or clear your current cart before switching markets."); return; }
    setShoppingBusy(true); setShoppingError(""); setShoppingMessage("");
    try { await addToCart(user.uid, listingId); await refreshShoppingData(user.uid); setShoppingMessage("Added to your cart."); }
    catch (error) { setShoppingError(error instanceof Error ? error.message : "Could not add this product."); }
    finally { setShoppingBusy(false); }
  };
  const saveProduct = async (listingId: string) => {
    if (!user) { setAuthMode("login"); setShoppingMessage("Log in or create an account to save products."); openPage("account"); return; }
    setShoppingBusy(true); setShoppingError(""); setShoppingMessage("");
    try { await toggleWishlist(user.uid, listingId, wishlistIds.includes(listingId)); await refreshShoppingData(user.uid); }
    catch (error) { setShoppingError(error instanceof Error ? error.message : "Could not update your wishlist."); }
    finally { setShoppingBusy(false); }
  };
  const markRecentlyViewed = (listingId: string) => { setRecentlyViewedIds(current => { const next = [listingId, ...current.filter(id => id !== listingId)].slice(0,8); try { localStorage.setItem("sunnet-recently-viewed", JSON.stringify(next)); } catch { /* Device storage may be unavailable. */ } return next; }); };
  const toggleCompare = (listingId: string) => {
    setCompareIds(current => {
      const next = current.includes(listingId) ? current.filter(id => id !== listingId) : current.length >= 3 ? current : [...current, listingId];
      try { localStorage.setItem("sunnet-compare", JSON.stringify(next)); } catch { /* Device storage may be unavailable. */ }
      return next;
    });
  };
  const changeCartQuantity = async (listingId: string, quantity: number) => {
    if (!user) return;
    setShoppingBusy(true); setShoppingError("");
    try { if (quantity < 1) await removeFromCart(user.uid, listingId); else await setCartQuantity(user.uid, listingId, quantity); await refreshShoppingData(user.uid); }
    catch (error) { setShoppingError(error instanceof Error ? error.message : "Could not update your cart."); }
    finally { setShoppingBusy(false); }
  };
  const startCheckout = async () => {
    if (!user || cartItems.length === 0) return;
    setCheckoutBusy(true); setShoppingError(""); setShoppingMessage(""); setTransferDetails(null);
    try {
      const token = await user.getIdToken();
      const response = await fetch("/api/checkout/create", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ paymentMethod }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Checkout could not start.");
      if (paymentMethod === "bank_transfer" && data.bankDetails) {
        setTransferDetails({ ...data.bankDetails, reference: data.txRef, amountMinor: data.totalMinor });
      }
      setShoppingMessage(data.message ?? "Your order has been placed.");
      await refreshShoppingData(user.uid);
    } catch (error) { setShoppingError(error instanceof Error ? error.message : "Checkout could not start."); }
    finally { setCheckoutBusy(false); }
  };

  const cartCurrency = cartItems[0]?.product.price.currency ?? currencyForCountry(countryCode);
  const cartCompatible = cartItems.every(item => item.product.countryCode === countryCode && item.product.price.currency === cartCurrency);
  const cartSubtotal = cartCompatible ? cartItems.reduce((sum, item) => sum + item.product.price.amountMinor * item.quantity, 0) : 0;
  const buyerFee = Math.round(cartSubtotal * 0.01);
  const visibleProducts = products.filter(product => (!activeCategory || product.categoryId === activeCategory) && (!query.trim() || [product.title, product.description, product.city, product.categoryId].some(value => value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))));

  const openPage = (nextPage: "landing" | "home" | "account" | "profile" | "seller-verification" | "admin" | "ai") => {
    const hash = nextPage === "landing" ? "#landing" : nextPage === "home" ? "#/marketplace" : nextPage === "account" ? "#/account" : nextPage === "profile" ? "#/profile" : nextPage === "seller-verification" ? "#/seller-verification" : nextPage === "admin" ? "#/admin" : "#/ai";
    if (window.location.hash !== hash) window.location.hash = hash;
    setPage(nextPage);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    setMenuOpen(false);
  };

  const submitListing = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!user) return;
    setListingError(""); setListingMessage(""); setListingBusy(true);
    try {
      const amount = Math.round(Number(listingPrice) * 100);
      if (!Number.isSafeInteger(amount) || amount < 1) throw new Error("Enter a valid price greater than zero.");
      const files = listingImages ? Array.from(listingImages) : [];
      if (files.length < 1 || files.length > 5) throw new Error("Choose between 1 and 5 product images.");
      await createProductListing(user.uid, { title: listingTitle, description: listingDescription, categoryId: listingCategory, priceAmountMinor: amount, inventoryCount: Number(listingStock), condition: listingCondition, city: listingCity, images: files, countryCode, currency: currencyForCountry(countryCode) });
      setListingMessage("Your product has been submitted for review. It will not appear publicly until approved.");
      setListingTitle(""); setListingDescription(""); setListingPrice(""); setListingStock("1"); setListingCity(""); setListingImages(null);
      const input = document.getElementById("listing-images") as HTMLInputElement | null; if (input) input.value = "";
    } catch (error) { setListingError(error instanceof Error ? error.message : "Could not submit product."); }
    finally { setListingBusy(false); }
  };

  const submitVerification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    setVerificationError(""); setVerificationMessage(""); setVerificationBusy(true);
    try {
      await ensureUserProfile(user);
      await submitSellerVerification(user.uid, { businessName, phone: businessPhone, businessType });
      setVerificationMessage("Your seller verification request has been submitted. SUNNET will review it before granting verified status.");
    } catch (error) {
      setVerificationError(error instanceof Error ? error.message : "Could not submit your request.");
    } finally { setVerificationBusy(false); }
  };

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => setOtpCooldown(value => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown > 0]);

  const sendOtpForUser = async (activeUser: User) => {
    const token = await activeUser.getIdToken(true);
    const response = await fetch("/api/auth/send-otp", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: "{}" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error ?? "We couldn't send your verification code.");
    setOtpCode(""); setOtpMessage(data.message ?? "A verification code has been sent to your email.");
    setOtpCooldown(Number(data.resendIn ?? 60));
  };
  const resendOtp = async () => {
    if (!user || otpCooldown > 0 || otpResendBusy) return;
    setOtpResendBusy(true); setAuthError(""); setOtpMessage("");
    try { await sendOtpForUser(user); }
    catch (error) { setAuthError(error instanceof Error ? error.message : "We couldn't resend your code."); }
    finally { setOtpResendBusy(false); }
  };
  const verifyOtp = async () => {
    if (!user || otpCode.length !== 6 || otpBusy) return;
    setOtpBusy(true); setAuthError(""); setOtpMessage("");
    try {
      const token = await user.getIdToken(true);
      const response = await fetch("/api/auth/verify-otp", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ code: otpCode }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "That code could not be verified.");
      await reload(user);
      const refreshed = auth?.currentUser ?? user;
      await reload(refreshed);
      await ensureUserProfile(refreshed);
      setUser(refreshed); setOtpCode(""); setOtpCooldown(0);
      setAuthMessage("Your email is verified. Complete your profile to personalise your SUNNET account.");
      openPage("profile");
    } catch (error) { setAuthError(error instanceof Error ? error.message : "We couldn't verify your code. Please try again."); }
    finally { setOtpBusy(false); }
  };

  const resetPassword = async () => {
    setAuthError(""); setAuthMessage("");
    if (!auth) { setAuthError("Authentication is not connected yet."); return; }
    const cleanEmail = email.trim();
    if (!cleanEmail) { setAuthError("Enter your email address first, then choose Forgot password."); return; }
    setResetBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setAuthMessage("Password reset link sent. Check your inbox and spam folder.");
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String((error as {code:string}).code) : "";
      setAuthError(code === "auth/user-not-found" ? "No SUNNET account was found for that email address." : code === "auth/invalid-email" ? "Enter a valid email address." : "We couldn't send the reset link. Please try again.");
    } finally { setResetBusy(false); }
  };

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setAuthError(""); setAuthMessage(""); setOtpMessage("");
    if (!auth) { setAuthError("Authentication is not connected yet. Firebase project configuration is required."); return; }
    if (authMode === "register" && password !== passwordConfirm) { setAuthError("Your passwords do not match."); return; }
    setAuthBusy(true);
    try {
      await authPersistenceReady;
      if (authMode === "register") {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        localStorage.setItem("sunnet-pending-profile-" + credential.user.uid, JSON.stringify({ displayName: displayName.trim() }));
        await sendOtpForUser(credential.user);
        setPassword(""); setPasswordConfirm("");
      } else {
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (!credential.user.emailVerified) { await sendOtpForUser(credential.user); setPassword(""); }
        else { await ensureUserProfile(credential.user); setAuthMessage("You are signed in. Your SUNNET account profile is ready."); setPassword(""); }
      }
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String((error as {code:string}).code) : "";
      const friendly: Record<string,string> = {
        "auth/invalid-credential":"Email or password is incorrect. Check your details and try again.",
        "auth/user-not-found":"No account was found with this email. Create an account to get started.",
        "auth/wrong-password":"Email or password is incorrect. Try again or reset your password.",
        "auth/email-already-in-use":"An account already exists with this email. Log in instead.",
        "auth/weak-password":"Choose a stronger password with at least 6 characters.",
        "auth/too-many-requests":"Too many attempts. Wait a little before trying again.",
        "auth/network-request-failed":"Connection problem. Check your internet and try again.",
        "auth/invalid-email":"Enter a valid email address."
      };
      setAuthError(error instanceof Error && !("code" in error) ? error.message : friendly[code] ?? "Authentication failed. Please check your details and try again.");
    } finally { setAuthBusy(false); }
  };

  return (
    <main data-page={page}>
      {showSplash && <div className="sunnet-splash" role="status" aria-label="Loading SUNNET"><div className="splash-pattern" aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/><i/><i/></div><div className="splash-continent" aria-hidden="true"><span className="sunnet-geo-mark"/></div><div className="splash-brand"><span className="brand-mark"><span/></span><span>SUNNET</span></div><div className="splash-tagline">BUY. SELL. ADVERTISE. GROW.</div><div className="splash-line"><i/></div><p>ROOTED IN AFRICA. OPEN TO THE WORLD.</p></div>}
      {countryPickerOpen && <div className="country-overlay passport-overlay" role="dialog" aria-modal="true" aria-labelledby="country-title">
        <div className="passport-card">
          <div className="passport-kente" aria-hidden="true"/>
          <div className="passport-inner">
            <div className="passport-top"><button className="passport-brand" onClick={()=>setCountryPickerOpen(false)}><span className="brand-mark"><span/></span><b>SUNNET<span>.</span></b></button><div className="passport-stepno">STEP {passportStep} / 2 <i className={passportStep===1?"active":""}/><i className={passportStep===2?"active":""}/></div></div>
            {passportStep===1 ? <>
              <h2 id="country-title">Where are you<br/>joining from?</h2>
              <p className="passport-sub">Choose your country so we can tailor SUNNET for you.</p>
              {detectedCountry && <div className="passport-detect"><span>Detected region: <b>{countries.find(country=>country.code===detectedCountry)?.name}</b></span><button onClick={()=>{setCountryDraft(detectedCountry);setPassportStep(2);}}>Use this</button></div>}
              <label className="passport-search"><Search size={18}/><input autoFocus value={countrySearch} onChange={event=>setCountrySearch(event.target.value)} placeholder="Search country or code (+234)" aria-label="Search country"/></label>
              <div className="passport-regions">{[["all","All"],["a","Africa"],["e","Europe"],["m","Americas"],["s","Asia & Middle East"],["o","Oceania"]].map(([key,label])=><button key={key} className={passportRegion===key?"active":""} onClick={()=>setPassportRegion(key)}>{label}</button>)}</div>
              {!countrySearch && passportRegion==="all" && <><div className="passport-label">QUICK PICKS</div><div className="passport-quick">{featuredCountries.map(country=><button key={country.code} onClick={()=>{setCountryDraft(country.code);setPassportStep(2);}}><span>{countryFlag(country.code)}</span><b>{country.name}</b></button>)}</div></>}
              <div className="passport-label">{countrySearch ? filteredCountries.length+" RESULTS" : "ALL COUNTRIES"}</div>
              <div className="passport-country-list">{filteredCountries.map(country=><button key={country.code} className={countryDraft===country.code?"selected":""} onClick={()=>{setCountryDraft(country.code);setPassportStep(2);}}><span className="passport-flag">{countryFlag(country.code)}</span><b>{country.name}</b><small>+{countryDialCodes[country.code] ?? "—"}</small></button>)}</div>
            </> : <>
              <h2 id="country-title">Welcome<br/>to your <em>market.</em></h2>
              <p className="passport-sub">Your SUNNET experience is ready for the country you selected.</p>
              <button className="passport-selected-country" onClick={()=>setPassportStep(1)}><span>{countryFlag(countryDraft)}</span><div><small>YOUR SELECTED COUNTRY</small><b>{countries.find(country=>country.code===countryDraft)?.name ?? countryDraft}</b><small>+{countryDialCodes[countryDraft] ?? "Dialling code unavailable"}</small></div><em>CHANGE ↺</em></button>
              <div className="passport-account-note"><ShieldCheck size={18}/><span>Use your existing SUNNET account to sign in or create an account. Your country will be saved to this device and synced to your profile after sign-in.</span></div>
              <button className="passport-continue" onClick={continueFromPassport}>Continue to SUNNET account <ArrowRight size={17}/></button>
              <button className="passport-back" onClick={()=>setPassportStep(1)}>← Back to country selection</button>
            </>}
          </div>
        </div>
      </div>}
      {menuOpen && <button className="mobile-nav-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)}/>}
      <header className="topbar">
        <a className="brand" href="#landing" aria-label="SUNNET landing page"><span className="brand-mark" aria-hidden="true"><span/></span><span>SUNNET</span></a>
        <nav className={menuOpen ? "nav nav-open" : "nav"}>
          {page === "landing" ? <>
            <button onClick={() => openPage("home")}>Marketplace</button><button onClick={() => scrollTo("landing-how")}>How it works</button><button onClick={() => {setAuthMode("register");openPage("account")}}>Start selling</button>
          </> : page === "home" ? <>
            <button onClick={() => scrollTo("products")}>Explore</button>
            <button onClick={() => scrollTo("cart")}>Cart {cartItems.reduce((sum,item)=>sum+item.quantity,0) > 0 ? `(${cartItems.reduce((sum,item)=>sum+item.quantity,0)})` : ""}</button>
            <button onClick={() => scrollTo("how")}>How it works</button>
            <button onClick={() => scrollTo("business")}>For business</button>
            <button onClick={() => scrollTo("story")}>Our story</button>
          </> : <button onClick={() => openPage("home")}>← Back to marketplace</button>}
          {!user && <button onClick={() => {setAuthMode("register");openPage("account")}}>Create account</button>}
          {!user && <button onClick={() => {setAuthMode("login");openPage("account")}}>Log in</button>}
          {user && <><button onClick={() => openPage("account")}>Account session</button><button onClick={() => openPage("profile")}>My profile</button><button onClick={() => {setAccountTab("wallet");openPage("account")}}>My wallet</button><button onClick={() => openPage("seller-verification")}>Seller verification</button>{sellerVerified && <button onClick={() => openPage("ai")}>SUNNET AI</button>}{isSunnetAdmin && <button onClick={() => openPage("admin")}>Admin dashboard</button>}</>}
        </nav>
        <div className="top-actions">
          <button className="country-nav" onClick={openPassport}><Globe2 size={15}/><span>{selectedCountry}</span></button><button className="icon-btn" aria-label="Toggle theme" onClick={() => setDark(!dark)}>{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
          {user ? <button className="login-link user-link" onClick={() => openPage("account")}><UserRound size={15}/> My account</button> : <button className="login-link" onClick={() => {setAuthMode("login");openPage("account")}}>Log in</button>}
          {user && <button className="icon-btn" aria-label="Sign out" onClick={() => auth && signOut(auth)}><LogOut size={17}/></button>}
          <button className="icon-btn mobile-menu" aria-label="Toggle navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X/> : <Menu/>}</button>
        </div>
      </header>

      {page === "landing" && <section className="landing-page">
        <div className="landing-visual" aria-hidden="true"><div className="landing-orbit landing-orbit-a"/><div className="landing-orbit landing-orbit-b"/><div className="landing-sunnet-mark"><span>S</span><small>BUY · SELL · GROW</small></div><span className="landing-stamp">ROOTED IN AFRICA<br/>OPEN TO THE WORLD</span><span className="landing-coordinate">06° 27 N / 03° 23 E</span><div className="landing-floating landing-floating-one"><ShoppingBag size={17}/><span><b>Discover more</b><small>Find something unexpected</small></span></div><div className="landing-floating landing-floating-two"><Globe2 size={17}/><span><b>Trade without borders</b><small>Local roots. Global reach.</small></span></div></div>
        <div className="landing-copy"><div className="eyebrow"><span className="pulse"/> THE NEW WAY TO MOVE COMMERCE</div><p className="landing-kicker">BUY. SELL. ADVERTISE. GROW.</p><h1>Your world.<br/>Your market.<br/><em>More possibility.</em></h1><p className="landing-description">Discover good finds, build your business and connect with a marketplace made for the way Africa moves — with room for the whole world.</p><div className="landing-actions"><button className="button" onClick={() => openPage("home")}>Explore marketplace <ArrowRight size={17}/></button><button className="landing-secondary" onClick={() => {setAuthMode("register");openPage("account")}}>Create your account <ArrowRight size={16}/></button></div><div className="landing-proof"><span><i/> ONE ACCOUNT FOR BUYING & SELLING</span><span>STARTING IN NIGERIA · GOING GLOBAL</span></div></div>
        <div className="landing-bottom" id="landing-how"><span>01 / DISCOVER</span><span>02 / SELL</span><span>03 / ADVERTISE</span><span>04 / GROW</span></div>
        <div className="landing-extras">
          <div className="landing-extras-heading"><div><span className="eyebrow">MORE THAN A MARKETPLACE</span><h2>One place. <em>Many possibilities.</em></h2></div><button className="text-link" onClick={() => openPage("home")}>Explore the marketplace <ArrowRight size={15}/></button></div>
          <div className="landing-feature-grid">
            <article><span className="landing-feature-icon"><ShoppingBag size={20}/></span><small>01 / DISCOVER</small><h3>Find your next favourite.</h3><p>Browse products across everyday essentials, fashion, tech and more.</p></article>
            <article><span className="landing-feature-icon"><Store size={20}/></span><small>02 / SELL</small><h3>Put your business out there.</h3><p>One account lets you shop and sell. Verify once to unlock seller tools.</p></article>
            <article><span className="landing-feature-icon"><Megaphone size={20}/></span><small>03 / GET NOTICED</small><h3>Give good things a stage.</h3><p>Promote your products and reach customers ready to discover.</p></article>
            <article><span className="landing-feature-icon"><Globe2 size={20}/></span><small>04 / GO FURTHER</small><h3>Local roots. Global outlook.</h3><p>Start in your market and be part of a bigger world of commerce.</p></article>
          </div>
          <div className="landing-final-cta"><div><span className="eyebrow">YOUR NEXT MOVE STARTS HERE</span><h2>Come curious.<br/><em>Leave connected.</em></h2></div><button className="button" onClick={() => openPage("home")}>Enter SUNNET <ArrowRight size={17}/></button></div>
        </div>
      </section>}

      <section className="hero">
        <div className="hero-grid" aria-hidden="true"/><div className="hero-kente" aria-hidden="true"><i/><i/><i/><i/><i/><i/></div>
        <div className="hero-glow" aria-hidden="true"/>
        <div className="hero-copy">
          <div className="eyebrow"><span className="pulse"/> {selectedCountry.toUpperCase()} MARKETPLACE <span className="eyebrow-sep">·</span> ROOTED IN AFRICA, OPEN TO THE WORLD</div>
          <h1>There’s more<br/>out there. <span>Find it.</span></h1>
          <p className="hero-sub">From unexpected finds to everyday favourites. Explore a marketplace made for curious minds, ambitious sellers and everything in between.</p>
          <form className="searchbar" onSubmit={(e) => { e.preventDefault(); scrollTo("products"); }}>
            <Search size={20}/>
            <input aria-label="Search products and categories" value={query} onChange={e => setQuery(e.target.value)} placeholder="What are you looking for today?"/>
            <button className="button search-submit" type="submit">Search <ArrowRight size={16}/></button>
          </form>
          <div className="quick-links"><span>Popular:</span><button onClick={() => {setQuery("Phones");scrollTo("products")}}>Phones</button><button onClick={() => {setQuery("Fashion");scrollTo("products")}}>Fashion</button><button onClick={() => {setQuery("Laptops");scrollTo("products")}}>Laptops</button><button onClick={() => {setQuery("Home");scrollTo("products")}}>Home essentials</button></div>
          <div className="hero-stats"><div><b>16+</b><span>WAYS TO EXPLORE</span></div><div><b>01</b><span>ACCOUNT FOR ALL</span></div><div><b>∞</b><span>ROOM TO DISCOVER</span></div></div>
        </div>
        <div className="hero-visual">
          <div className="orbit orbit-one"/><div className="orbit orbit-two"/>
          <div className="visual-core"><span className="core-ring">S</span><span className="core-caption">BUY · SELL · GROW</span><span className="core-africa" aria-hidden="true"><span className="sunnet-geo-mark"/></span></div>
          <div className="float-card float-top"><Globe2/><div><b>Lagos ↔ The world</b><small>Local roots. Global reach.</small></div></div>
          <div className="float-card float-bottom"><ShoppingBag/><div><b>Your next discovery</b><small>One marketplace. More possibility.</small></div></div>
          <div className="visual-coordinate">06° 27' N&nbsp; / &nbsp;03° 23' E</div>
        </div>
      </section>

      <div className="marquee"><div className="marquee-track">{["LAGOS","NAIROBI","ACCRA","LONDON","CAPE TOWN","DUBAI","KIGALI","TORONTO","DAKAR","NEW YORK","CAIRO","PARIS"].map(city => <span key={city}>{city}<i className="marquee-separator" aria-hidden="true"/></span>)}</div></div>

      <section className="market-pulse-section" aria-label="Marketplace activity">
        <div className="market-pulse-head"><div><div className="eyebrow">A LIVE LOOK AT YOUR MARKET</div><h2>Every market has<br/><em>its own rhythm.</em></h2><p>Explore the marketplace as it grows in {selectedCountry}.</p></div><span className="market-pulse-live"><i/> MARKET SNAPSHOT</span></div>
        <div className="market-pulse-grid">
          <article><span className="pulse-number">{products.length.toLocaleString()}</span><span className="pulse-label">APPROVED FINDS</span><p>Products currently available to explore.</p></article>
          <article><span className="pulse-number">{new Set(products.map(product=>product.categoryId)).size.toString().padStart(2,"0")}</span><span className="pulse-label">CATEGORIES ACTIVE</span><p>Different corners of the market represented.</p></article>
          <article><span className="pulse-number">{new Set(products.map(product=>product.city.trim().toLowerCase()).filter(Boolean)).size.toString().padStart(2,"0")}</span><span className="pulse-label">SELLER LOCATIONS</span><p>Locations represented by approved listings.</p></article>
        </div>
        <div className="market-pulse-bottom"><span>Numbers update from approved listings in this selected market.</span><button className="text-link" onClick={()=>scrollTo("products")}>Explore the listings <ArrowRight size={15}/></button></div>
      </section>

      <section className="section" id="explore">
        <div className="section-heading"><div><div className="eyebrow">YOUR WORLD, IN ONE PLACE</div><h2>Explore what's <em>possible.</em></h2><p>From everyday essentials to your next big find, start somewhere good.</p></div><a className="text-link" href="#categories">Browse categories <ArrowRight size={16}/></a></div>
        <div className="category-grid" id="categories">{categories.map(([name,desc,id],i) => { const CategoryIcon = categoryIcons[id as keyof typeof categoryIcons] ?? Shapes; return <a className="category-card" href="#products" onClick={() => setActiveCategory(id)} key={id}><span className="category-symbol"><CategoryIcon size={29} strokeWidth={1.6} aria-hidden="true"/></span><span className="category-index">0{i+1}</span><h3>{name}</h3><p>{desc}</p><ArrowRight className="category-arrow" size={18}/></a>; })}</div>
      </section>

      <section className="section products-section" id="products">
        <div className="section-heading"><div><div className="eyebrow">THE MARKETPLACE</div><h2>Discover your <em>next find.</em></h2><p>Explore approved products available in {selectedCountry}.</p></div><div className="product-tools"><label className="product-filter-label">CATEGORY<select value={activeCategory} onChange={event => setActiveCategory(event.target.value)}><option value="">All categories</option>{marketplaceCategories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><button className="text-link" onClick={() => {setActiveCategory("");setQuery("");}}>Clear filters</button></div></div>
        {query.trim() && <p className="results-note">Showing matches for “{query.trim()}”</p>}
        {productsError && <div className="auth-error" role="alert">{productsError}</div>}
        {productsBusy ? <div className="products-empty">Loading marketplace listings…</div> : visibleProducts.length === 0 ? <div className={products.length ? "products-empty" : "marketplace-launch"}>{products.length ? <><ShoppingBag size={28}/><h3>No products match those filters.</h3><p>Try another search or clear your category filter.</p><button className="button button-small" onClick={() => {setActiveCategory("");setQuery("");}}>Explore all products</button></> : <><div className="launch-art"><div className="launch-orbit launch-orbit-one"/><div className="launch-orbit launch-orbit-two"/><div className="launch-center"><Store size={36} strokeWidth={1.4}/><span>YOUR<br/>MARKET</span></div><span className="launch-token token-a"><ShoppingBag size={18}/></span><span className="launch-token token-b"><Globe2 size={18}/></span><span className="launch-token token-c"><Sparkles size={18}/></span></div><div className="launch-copy"><span className="eyebrow">A NEW MARKET IS TAKING SHAPE</span><h3>Be here for<br/><em>the first finds.</em></h3><p>The shelves are opening. Discover SUNNET early, or become one of the first verified sellers bringing something worth finding.</p><div className="launch-actions"><button className="button" onClick={() => {setAuthMode("register");openPage("account");}}>Join SUNNET <ArrowRight size={16}/></button><button className="text-link" onClick={() => {setAuthMode("register");openPage("account");}}>Bring your store to SUNNET ↗</button></div><div className="launch-foot"><span><i/> MARKETPLACE OPENING IN {selectedCountry.toUpperCase()}</span><span>BUY · SELL · GROW</span></div></div></>}</div> :
          <div className="product-grid">{visibleProducts.map(product => <article className="product-card" key={product.id} onClick={() => markRecentlyViewed(product.id)}><div className="product-image">{product.imageUrls[0] ? <img src={product.imageUrls[0]} alt={product.title} loading="lazy"/> : <div className="product-image-placeholder"><ShoppingBag size={30}/></div>}<span className="product-condition">{product.condition}</span><button className={wishlistIds.includes(product.id) ? "wishlist-button saved" : "wishlist-button"} aria-label={wishlistIds.includes(product.id) ? "Remove from wishlist" : "Add to wishlist"} onClick={() => saveProduct(product.id)} disabled={shoppingBusy}><Heart size={17} fill={wishlistIds.includes(product.id) ? "currentColor" : "none"}/></button></div><div className="product-card-body"><span className="product-category">{marketplaceCategories.find(category => category.id === product.categoryId)?.name ?? "Marketplace"}</span><h3>{product.title}</h3><p className="product-description">{product.description}</p><div className="product-card-bottom"><strong>{moneyFormat(product.price.amountMinor, product.price.currency)}</strong><span>{product.city}</span></div><small className="product-stock">{product.inventoryCount} available</small><button className={compareIds.includes(product.id) ? "compare-toggle selected" : "compare-toggle"} onClick={() => toggleCompare(product.id)} aria-pressed={compareIds.includes(product.id)}>{compareIds.includes(product.id) ? "✓ Added to compare" : "＋ Compare"}</button><button className="quick-view-button" onClick={event => {event.stopPropagation();markRecentlyViewed(product.id);setQuickViewProduct(product);}}><Search size={14}/> Quick view</button><button className="button add-cart-button" onClick={() => addProduct(product.id)} disabled={shoppingBusy || product.inventoryCount < 1}><ShoppingBag size={15}/> Add to cart</button></div></article>)}</div>}
        {recentlyViewedIds.length > 0 && <section className="recently-viewed-panel" aria-label="Recently explored products"><div className="recently-viewed-heading"><div><div className="eyebrow">YOUR DISCOVERY TRAIL</div><h3>Recently <em>explored.</em></h3><p>Pick up where your curiosity left off.</p></div><button className="text-link" onClick={() => {setRecentlyViewedIds([]);try{localStorage.removeItem("sunnet-recently-viewed");}catch{/* storage */}}}>Clear history</button></div><div className="recently-viewed-grid">{recentlyViewedIds.map(id => {const product=products.find(item=>item.id===id);return product ? <article key={id} className="recently-viewed-card"><div className="recently-viewed-image">{product.imageUrls[0] ? <img src={product.imageUrls[0]} alt={product.title} loading="lazy"/> : <ShoppingBag size={22}/>}</div><div className="recently-viewed-copy"><b>{product.title}</b><strong>{moneyFormat(product.price.amountMinor,product.price.currency)}</strong><small>{product.city}</small><button onClick={()=>addProduct(product.id)} disabled={shoppingBusy||product.inventoryCount<1}>Add to cart</button></div></article>:null;})}</div></section>}
        {compareIds.length > 0 && <section className="compare-panel" aria-label="Product comparison"><div className="compare-panel-heading"><div><div className="eyebrow">SIDE-BY-SIDE</div><h3>Compare your <em>shortlist.</em></h3><p>{compareIds.length} of 3 products selected. Comparison is saved on this device.</p></div><button className="text-link" onClick={() => {setCompareIds([]);try{localStorage.removeItem("sunnet-compare");}catch{/* storage */}}}>Clear</button></div><div className="compare-table-wrap"><table className="compare-table"><thead><tr><th>DETAIL</th>{compareIds.map(id=>{const p=products.find(item=>item.id===id);return <th key={id}>{p?.title ?? "Unavailable product"}<button aria-label={"Remove "+(p?.title??"product")+" from comparison"} onClick={()=>toggleCompare(id)}>×</button></th>})}</tr></thead><tbody><tr><th>Price</th>{compareIds.map(id=>{const p=products.find(item=>item.id===id);return <td key={id}>{p?moneyFormat(p.price.amountMinor,p.price.currency):"—"}</td>})}</tr><tr><th>Condition</th>{compareIds.map(id=><td key={id}>{products.find(item=>item.id===id)?.condition ?? "—"}</td>)}</tr><tr><th>Location</th>{compareIds.map(id=><td key={id}>{products.find(item=>item.id===id)?.city ?? "—"}</td>)}</tr><tr><th>Stock</th>{compareIds.map(id=><td key={id}>{products.find(item=>item.id===id)?.inventoryCount ?? "—"}</td>)}</tr></tbody></table></div></section>}        {shoppingMessage && <div className="auth-message">{shoppingMessage}</div>}{shoppingError && <div className="auth-error" role="alert">{shoppingError}</div>}
        <div className="marketplace-foot"><span>Showing up to 60 recently approved products in {selectedCountry}.</span><button className="text-link" onClick={() => getActiveListings({ countryCode }).then(setProducts).catch(() => setProductsError("Could not refresh listings."))}>Refresh listings <ArrowRight size={15}/></button></div>
      </section>

      {quickViewProduct && <div className="quick-view-backdrop" role="presentation" onClick={() => setQuickViewProduct(null)}><section className="quick-view-modal" role="dialog" aria-modal="true" aria-label={"Product details: "+quickViewProduct.title} onClick={event=>event.stopPropagation()}><button className="quick-view-close" aria-label="Close product details" onClick={()=>setQuickViewProduct(null)}>×</button><div className="quick-view-photo">{quickViewProduct.imageUrls[0] ? <img src={quickViewProduct.imageUrls[0]} alt={quickViewProduct.title}/> : <ShoppingBag size={40}/>}<span>{quickViewProduct.condition}</span></div><div className="quick-view-details"><div className="eyebrow">{marketplaceCategories.find(category=>category.id===quickViewProduct.categoryId)?.name ?? "Marketplace"} · PRODUCT DETAILS</div><h2>{quickViewProduct.title}</h2><strong className="quick-view-price">{moneyFormat(quickViewProduct.price.amountMinor,quickViewProduct.price.currency)}</strong><p>{quickViewProduct.description}</p><div className="quick-view-meta"><span><Globe2 size={15}/> {quickViewProduct.city}, {countries.find(country=>country.code===quickViewProduct.countryCode)?.name ?? quickViewProduct.countryCode}</span><span><ShoppingBag size={15}/> {quickViewProduct.inventoryCount} available</span></div><div className="quick-view-actions"><button className="button" onClick={()=>{addProduct(quickViewProduct.id);setQuickViewProduct(null);}} disabled={shoppingBusy||quickViewProduct.inventoryCount<1}><ShoppingBag size={15}/> Add to cart</button><button className="quick-view-save" onClick={()=>saveProduct(quickViewProduct.id)} disabled={shoppingBusy}><Heart size={15} fill={wishlistIds.includes(quickViewProduct.id)?"currentColor":"none"}/> {wishlistIds.includes(quickViewProduct.id)?"Saved":"Save item"}</button><button className="quick-view-compare" onClick={()=>toggleCompare(quickViewProduct.id)}>{compareIds.includes(quickViewProduct.id)?"In comparison":"Compare"}</button></div></div></section></div>}
      <section className="section cart-section" id="cart">
        <div className="section-heading"><div><div className="eyebrow">YOUR SHOPPING</div><h2>Cart & <em>saved finds.</em></h2><p>Your cart is saved to your SUNNET account.</p></div><span className="cart-count">{cartItems.reduce((sum, item) => sum + item.quantity, 0)} items</span></div>
        {!user ? <div className="products-empty"><ShoppingBag size={26}/><h3>Sign in to see your cart</h3><p>Your cart and wishlist stay connected to your account.</p><button className="button button-small" onClick={() => {setAuthMode("login");openPage("account");}}>Sign in or create account</button></div> : <>
          {shoppingError && <div className="auth-error" role="alert">{shoppingError}</div>}
          <div className="cart-layout"><div className="cart-list">{cartItems.length === 0 ? <div className="products-empty"><ShoppingBag size={26}/><h3>Your cart is empty</h3><p>Explore the marketplace and add something you like.</p><button className="button button-small" onClick={() => scrollTo("products")}>Explore products</button></div> : cartItems.map(item => <article className="cart-item" key={item.listingId}><img src={item.product.imageUrls[0] ?? ""} alt={item.product.title}/><div className="cart-item-info"><b>{item.product.title}</b><small>{item.product.city} · {moneyFormat(item.product.price.amountMinor, item.product.price.currency)}</small><div className="quantity-control"><button aria-label="Decrease quantity" disabled={shoppingBusy} onClick={() => changeCartQuantity(item.listingId,item.quantity-1)}><Minus size={14}/></button><span>{item.quantity}</span><button aria-label="Increase quantity" disabled={shoppingBusy} onClick={() => changeCartQuantity(item.listingId,item.quantity+1)}><Plus size={14}/></button><button aria-label="Remove item" className="remove-cart" disabled={shoppingBusy} onClick={() => changeCartQuantity(item.listingId,0)}><Trash2 size={14}/> Remove</button></div></div><strong>{moneyFormat(item.product.price.amountMinor * item.quantity, item.product.price.currency)}</strong></article>)}</div>
            <aside className="cart-summary"><h3>Order summary</h3><div><span>Subtotal</span><b>{moneyFormat(cartSubtotal, cartCurrency)}</b></div><div><span>Buyer service fee (1%)</span><b>{moneyFormat(buyerFee, cartCurrency)}</b></div><div className="cart-total"><span>Estimated total</span><b>{moneyFormat(cartSubtotal+buyerFee, cartCurrency)}</b></div><p>Delivery charges, final stock and seller availability are confirmed at checkout.</p>{!cartCompatible && <p className="auth-error">Your cart includes products from another country or currency. Change your market or clear the cart.</p>}{cartCurrency !== "NGN" && <p className="auth-footnote">International payment in {cartCurrency} is not enabled yet. SUNNET is preparing local payment support for this market.</p>}<div className="checkout-methods"><h4>Choose how to pay</h4><label className={paymentMethod==="wallet"?"checkout-method active":"checkout-method"}><input type="radio" name="sunnet-payment-method" value="wallet" checked={paymentMethod==="wallet"} onChange={()=>setPaymentMethod("wallet")}/><span><b>SUNNET Wallet</b><small>Pay instantly from your available wallet balance.</small></span><Wallet size={19}/></label><label className={paymentMethod==="cash_on_delivery"?"checkout-method active":"checkout-method"}><input type="radio" name="sunnet-payment-method" value="cash_on_delivery" checked={paymentMethod==="cash_on_delivery"} onChange={()=>setPaymentMethod("cash_on_delivery")}/><span><b>Cash on Delivery</b><small>Pay when your order is delivered.</small></span><Truck size={19}/></label><label className={paymentMethod==="bank_transfer"?"checkout-method active":"checkout-method"}><input type="radio" name="sunnet-payment-method" value="bank_transfer" checked={paymentMethod==="bank_transfer"} onChange={()=>setPaymentMethod("bank_transfer")}/><span><b>Bank Transfer</b><small>Transfer to the official SUNNET/PAXORA account.</small></span><ShieldCheck size={19}/></label></div><button className="button" onClick={startCheckout} disabled={checkoutBusy || cartItems.length === 0 || !cartCompatible || cartCurrency !== "NGN"}>{checkoutBusy ? "Placing your order…" : paymentMethod==="wallet" ? "Pay with SUNNET Wallet" : paymentMethod==="cash_on_delivery" ? "Place cash-on-delivery order" : "Continue to bank transfer"}</button></aside>
          </div>
          {transferDetails && <div className="transfer-instructions"><div className="eyebrow">BANK TRANSFER DETAILS</div><h4>Complete your payment</h4><div><span>Bank</span><b>{transferDetails.bankName}</b></div><div><span>Account name</span><b>{transferDetails.accountName}</b></div><div><span>Account number</span><b>{transferDetails.accountNumber}</b></div><div><span>Amount to transfer</span><b>{moneyFormat(transferDetails.amountMinor,"NGN")}</b></div><div><span>Payment reference</span><b>{transferDetails.reference}</b></div><p>{transferDetails.instructions}</p><small>Your order remains pending until SUNNET verifies the transfer. Use the exact reference in your transfer narration.</small></div>}
          <div className="wishlist-panel"><h3><Heart size={18}/> Your wishlist · {wishlistIds.length}</h3>{wishlistIds.length === 0 ? <p className="auth-footnote">Tap the heart on a product to save it here.</p> : <div className="wishlist-saved-grid">{wishlistIds.map(id => { const product = products.find(item => item.id === id); return product ? <article className="wishlist-saved-card" key={id}><div className="wishlist-saved-image">{product.imageUrls[0] ? <img src={product.imageUrls[0]} alt={product.title} loading="lazy"/> : <ShoppingBag size={22}/>}</div><div className="wishlist-saved-copy"><b>{product.title}</b><strong>{moneyFormat(product.price.amountMinor,product.price.currency)}</strong><small>{product.city}</small><div><button onClick={()=>addProduct(id)} disabled={shoppingBusy||product.inventoryCount<1}>Add to cart</button><button className="wishlist-remove" onClick={()=>saveProduct(id)} disabled={shoppingBusy} aria-label={"Remove "+product.title+" from wishlist"}>Remove</button></div></div></article> : <button className="wishlist-unavailable" key={id} onClick={()=>saveProduct(id)}>Unavailable saved item · Remove</button>; })}</div>}</div>
        </>}
      </section>

      <section className="how-section" id="how">
        <div className="section-heading"><div><div className="eyebrow">SIMPLE BY DESIGN</div><h2>One platform.<br/><em>More ways forward.</em></h2></div><p className="heading-note">A smoother way to discover, trade and grow — built around the people who make commerce move.</p></div>
        <div className="steps-grid"><article><span>01 / DISCOVER</span><ShoppingBag/><h3>Find what moves you.</h3><p>Explore products and discover sellers across the categories that matter.</p></article><article><span>02 / SELL</span><Store/><h3>Build your business.</h3><p>Bring your products online, manage orders and reach more customers.</p></article><article><span>03 / ADVERTISE</span><Megaphone/><h3>Get seen. Grow faster.</h3><p>Put your products and business in front of people ready to discover.</p></article></div>
      </section>

      <section className="trust-strip"><div><ShieldCheck/><span><b>Built with trust in mind</b><small>Safer marketplace experiences</small></span></div><div><Truck/><span><b>Commerce that moves</b><small>Designed around local needs</small></span></div><div><Sparkles/><span><b>Smarter discovery</b><small>Technology with purpose</small></span></div></section>

      <section className="business-section" id="business"><div className="business-panel"><div className="eyebrow">FOR SELLERS & BUSINESSES</div><h2>Your ambition<br/>deserves <em>a bigger stage.</em></h2><p>Start selling, connect with customers and take your business further with SUNNET.</p><button className="button" onClick={() => {setAuthMode("register");openPage("account")}}>Start selling <ArrowRight size={17}/></button><span className="business-watermark">GROW</span></div></section>

      <section className="story-section" id="story"><div className="eyebrow">ROOTED HERE. OPEN TO EVERYWHERE.</div><h2>Commerce should<br/>move <em>everyone forward.</em></h2><p>Born with an African perspective and built for a world of possibilities. SUNNET brings buyers, sellers and businesses closer — starting in Nigeria and growing beyond borders.</p><div className="story-tag"><Globe2 size={16}/> NIGERIA FIRST · INTERNATIONAL READY</div></section>

      {page === "account" && <section className={`account-section standalone-page ${user?.emailVerified ? "account-profile-mode" : ""}`} id="account">
        <div className={`account-intro ${user?.emailVerified ? "account-intro-hidden" : ""}`}><button className="text-link" onClick={() => openPage("home")}>← Back to marketplace</button><div className="eyebrow">{user && !user.emailVerified ? "EMAIL VERIFICATION" : user ? "ACCOUNT SESSION" : "YOUR NEXT MOVE"}</div><h2>{user && !user.emailVerified ? "One last step." : user ? "Welcome back." : "Ready to make"}<br/><em>{user && !user.emailVerified ? "Verify your email." : user ? "You're signed in." : "something happen?"}</em></h2><p>{user && !user.emailVerified ? "Enter the code we sent to your inbox." : user ? user.email : "Create your SUNNET account to get ready for marketplace access."}</p></div>
        {user && !user.emailVerified ? (
        <div className="auth-card sunnet-otp-card">
          <div className="otp-emblem"><ShieldCheck size={26}/></div>
          <div className="eyebrow">SECURE EMAIL CHECK</div>
          <h3>Verify your email</h3>
          <p>We sent a six-digit code to <b>{user.email}</b>. Enter it below to activate your SUNNET account.</p>
          {otpMessage && <div className="auth-message">{otpMessage}</div>}
          {authError && <div className="auth-error" role="alert">{authError}</div>}
          <label className="otp-code-label" htmlFor="sunnet-otp-code">YOUR 6-DIGIT CODE</label>
          <input id="sunnet-otp-code" className="otp-code-input" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otpCode} onChange={event=>setOtpCode(event.target.value.replace(/[^0-9]/g,"").slice(0,6))} placeholder="• • • • • •"/>
          <button className="button auth-submit" type="button" disabled={otpBusy||otpCode.length!==6} onClick={verifyOtp}>{otpBusy?"Verifying…":"Verify email"} <ArrowRight size={16}/></button>
          <div className="otp-resend-row"><span>{otpCooldown>0?"Resend code in "+otpCooldown+"s":"No code yet?"}</span><button type="button" disabled={otpCooldown>0||otpResendBusy} onClick={resendOtp}>{otpResendBusy?"Sending…":"Resend code"}</button></div>
          <button type="button" className="forgot-password" onClick={async()=>{if(auth)await signOut(auth);setOtpCode("");setOtpCooldown(0);setAuthError("");setAuthMode("login");}}>Use another account</button>
        </div>
        ) : user ? (
        <div className="auth-card auth-success account-profile-main"><div className="account-profile-welcome"><div className="eyebrow">YOUR SUNNET SPACE</div><h2>Welcome back, <em>{user.displayName?.trim() || user.email?.split("@")[0] || "there"}.</em></h2><p>Your profile, shopping and selling activity — all in one place.</p></div><Suspense fallback={<div className="component-loading">Loading your profile…</div>}><ProfilePanel user={user}/></Suspense><ShieldCheck size={30}/>
          {isSunnetAdmin && <section className="admin-moderation" hidden={accountTab!=="overview"}>
            <div className="admin-heading"><div><div className="eyebrow">CONTROL CENTRE</div><h3>Moderation queue</h3><p>Review seller applications and products before they go live.</p></div><button className="button button-small" onClick={() => loadAdminQueue(user)}>Refresh queue</button></div>
            {adminMessage && <div className="auth-message">{adminMessage}</div>}
            {adminError && <div className="auth-error" role="alert">{adminError}</div>}
            <h4>Seller applications · {adminQueue.sellers.length}</h4>
            {adminQueue.sellers.length === 0 ? <p className="auth-footnote">No pending seller applications.</p> : adminQueue.sellers.map(item => <article className="moderation-item" key={item.id}><div><b>{String(item.businessName ?? "Seller application")}</b><small>{String(item.businessType ?? "Business type not supplied")} · {String(item.phone ?? "")}</small></div><div className="moderation-actions"><button disabled={adminBusy} onClick={() => moderateSubmission("seller", item.id, "approve")}>Approve</button><button disabled={adminBusy} onClick={() => moderateSubmission("seller", item.id, "reject")}>Reject</button></div></article>)}
            <h4>Product listings · {adminQueue.listings.length}</h4>
            {adminQueue.listings.length === 0 ? <p className="auth-footnote">No pending product listings.</p> : adminQueue.listings.map(item => <article className="moderation-item" key={item.id}><div><b>{String(item.title ?? "Untitled product")}</b><small>{String(item.city ?? "Location not supplied")} · {String(item.categoryId ?? "Uncategorised")}</small></div><div className="moderation-actions"><button disabled={adminBusy} onClick={() => moderateSubmission("listing", item.id, "approve")}>Approve</button><button disabled={adminBusy} onClick={() => moderateSubmission("listing", item.id, "reject")}>Reject</button></div></article>)}
          </section>}
          <div className="account-dashboard-nav" role="tablist" aria-label="Account sections">{([["overview","Overview"],["orders","Orders"],["wallet","Wallet"],["wishlist","Wishlist"],["selling","Selling tools"]] as const).map(([key,label])=><button key={key} role="tab" aria-selected={accountTab===key} className={accountTab===key?"active":""} onClick={()=>setAccountTab(key)}>{label}</button>)}</div>
          <div className="account-tab-content" hidden={accountTab!=="overview"}>
          <h3>Email verified</h3><p>Your single SUNNET account can both buy and sell. {sellerVerified ? "Your seller verification is active." : "You can shop now and apply for seller verification whenever you are ready to sell."}</p><button className="button button-small" onClick={() => openPage("profile")}>Manage profile <ArrowRight size={15}/></button><button className="button button-small" onClick={() => openPage("seller-verification")}>{sellerVerified ? "View seller status" : "Apply for seller verification"} <ArrowRight size={15}/></button>
          </div>
          <div className="account-tab-content" hidden={accountTab!=="orders"}><h3>Your orders</h3><Suspense fallback={<div className="component-loading">Loading your orders…</div>}><OrderHub user={user}/></Suspense></div>
          <div className="account-tab-content" hidden={accountTab!=="wallet"}><h3>Your SUNNET wallet</h3><Suspense fallback={<div className="component-loading">Loading wallet…</div>}><WalletPanel user={user} isAdmin={isSunnetAdmin}/></Suspense></div>
          <div className="account-tab-content" hidden={accountTab!=="wishlist"}><h3>Saved for later</h3><p className="auth-footnote">Your saved products stay connected to this account session on this device.</p><div className="wishlist-saved-grid">{wishlistIds.length===0?<p className="auth-footnote">Your wishlist is empty. Browse the marketplace and save products with the heart icon.</p>:wishlistIds.map(id=>{const product=products.find(item=>item.id===id);return product?<article className="wishlist-saved-card" key={id}><div className="wishlist-saved-image">{product.imageUrls[0]?<img src={product.imageUrls[0]} alt={product.title} loading="lazy"/>:<ShoppingBag size={22}/>}</div><div className="wishlist-saved-copy"><b>{product.title}</b><strong>{moneyFormat(product.price.amountMinor,product.price.currency)}</strong><small>{product.city}</small><div><button onClick={()=>addProduct(id)} disabled={shoppingBusy||product.inventoryCount<1}>Add to cart</button><button className="wishlist-remove" onClick={()=>saveProduct(id)}>Remove</button></div></div></article>:<button className="wishlist-unavailable" key={id} onClick={()=>saveProduct(id)}>Unavailable saved item · Remove</button>})}</div></div>
          <div className="account-tab-content" hidden={accountTab!=="selling"}>{sellerVerified && <Suspense fallback={<div className="component-loading">Loading seller tools…</div>}><AdsStudio user={user}/></Suspense>}{sellerVerified && <Suspense fallback={<div className="component-loading">Loading SUNNET AI…</div>}><SunnetAI user={user}/></Suspense>}{!sellerVerified && <div className="auth-message">Complete seller verification to unlock campaigns, listing tools and SUNNET AI.</div>}<button className="button button-small" onClick={() => openPage("seller-verification")}>{sellerVerified?"View seller status":"Apply for seller verification"} <ArrowRight size={15}/></button><div className="seller-listing-panel"><h3>List a product</h3><p className="auth-footnote">{sellerVerified ? "Your seller account is verified. Submit products for marketplace review." : "Product publishing is locked until your seller account is verified."}</p>{listingMessage && <div className="auth-message">{listingMessage}</div>}{listingError && <div className="auth-error" role="alert">{listingError}</div>}<form className="auth-form" onSubmit={submitListing}><label>Product title<input required minLength={3} maxLength={100} value={listingTitle} onChange={e=>setListingTitle(e.target.value)} placeholder="What are you selling?"/></label><label>Description<textarea required minLength={15} maxLength={3000} rows={4} value={listingDescription} onChange={e=>setListingDescription(e.target.value)} placeholder="Describe the product and its important details."/></label><label>Category<select value={listingCategory} onChange={e=>setListingCategory(e.target.value)}>{marketplaceCategories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>Price ({currencyForCountry(countryCode)})<input required type="number" min="1" step="0.01" value={listingPrice} onChange={e=>setListingPrice(e.target.value)} placeholder={`Enter amount in ${currencyForCountry(countryCode)}`}/></label><label>Available quantity<input required type="number" min="1" max="100000" step="1" value={listingStock} onChange={e=>setListingStock(e.target.value)}/></label><label>Condition<select value={listingCondition} onChange={e=>setListingCondition(e.target.value as "new" | "used" | "refurbished")}><option value="new">New</option><option value="used">Used</option><option value="refurbished">Refurbished</option></select></label><label>City<input required value={listingCity} onChange={e=>setListingCity(e.target.value)} placeholder="e.g. Ikeja, Lagos"/></label><label>Product images (1–5)<input id="listing-images" type="file" accept="image/jpeg,image/png,image/webp" multiple required onChange={e=>setListingImages(e.target.files)}/><small className="auth-footnote">JPEG, PNG or WebP. Maximum 5 MB each.</small></label><button className="button auth-submit" type="submit" disabled={!sellerVerified || listingBusy}>{listingBusy ? "Submitting…" : "Submit product for review"} <ArrowRight size={16}/></button></form></div></div><button type="button" className="button" onClick={() => { if (auth) void signOut(auth); }}>Sign out <LogOut size={16}/></button>
        </div>
        ) : (
        <div className="auth-card sunnet-gateway-card">
          <div className="gateway-kente" aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/></div>
          <div className="gateway-brand"><span className="brand-mark"><span/></span><span>SUNNET<b>.</b></span><small>GLOBAL MARKET ACCESS</small></div>
          <button type="button" className="gateway-country" onClick={openPassport}><Globe2 size={17}/><span><small>YOUR MARKET</small><b>{selectedCountry} · {currencyForCountry(countryCode)}</b></span><em>CHANGE ↗</em></button>
          <div className="gateway-heading"><span className="eyebrow">ONE ACCOUNT. MORE POSSIBILITIES.</span><h3>{authMode==="login"?"Welcome back.":"Your next move starts here."}</h3><p>{authMode==="login"?"Log in to continue to the SUNNET marketplace.":"Create one SUNNET account to buy, sell and grow."}</p></div>
          <div className="auth-tabs"><button className={authMode==="register"?"active":""} onClick={()=>{setAuthMode("register");setAuthError("");setAuthMessage("")}}>Create account</button><button className={authMode==="login"?"active":""} onClick={()=>{setAuthMode("login");setAuthError("");setAuthMessage("")}}>Log in</button></div>
          {!firebaseConfigured && <div className="setup-note"><b>Foundation mode</b><span>Firebase config is not set. Connect the project's web app credentials to enable account actions.</span></div>}
          {authMessage && <div className="auth-message">{authMessage}</div>}
          {authError && <div className="auth-error" role="alert">{authError}</div>}
          
          <form onSubmit={submitAuth} className="auth-form">
            {authMode==="register" && <label>Full name<input type="text" required minLength={2} autoComplete="name" value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Your full name"/></label>}
            
            <label>Email address<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></label>
            <label className="password-field">Password<span className="password-input-wrap"><input type={passwordVisible?"text":"password"} required minLength={6} autoComplete={authMode==="register"?"new-password":"current-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters"/><button type="button" className="password-visibility" aria-label={passwordVisible?"Hide password":"Show password"} onClick={()=>setPasswordVisible(value=>!value)}>{passwordVisible?<EyeOff size={17}/>:<Eye size={17}/>}</button></span></label>
            {authMode==="register" && <label>Confirm password<input type="password" required minLength={6} autoComplete="new-password" value={passwordConfirm} onChange={e=>setPasswordConfirm(e.target.value)} placeholder="Re-enter your password"/></label>}
            <button className="button auth-submit" type="submit" disabled={authBusy || !firebaseConfigured}>{authBusy ? "Please wait…" : authMode==="register" ? "Create account" : "Log in"} <ArrowRight size={16}/></button>
            {authMode==="login" && <button type="button" className="forgot-password" onClick={resetPassword} disabled={resetBusy}>{resetBusy?"Sending reset link…":"Forgot password?"}</button>}
            <small className="auth-footnote">Email verification is required. We send a one-time code to your inbox.</small>
          </form>
        </div>
        )}
      </section>}


      {page === "admin" && (user && isSunnetAdmin ? <Suspense fallback={<div className="component-loading">Loading admin dashboard…</div>}><AdminDashboard user={user} onBack={() => openPage("home")}/></Suspense> : <section className="standalone-page admin-page"><div className="standalone-heading"><div className="eyebrow">RESTRICTED AREA</div><h1>Admin <em>access.</em></h1><p>This dashboard is available only to an authorised SUNNET administrator. Sign in with the configured admin account and verify your email.</p></div><button className="button" onClick={() => {setAuthMode("login");openPage("account");}}>Go to sign in</button></section>)}

      {page === "ai" && <section className="standalone-page ai-page"><div className="standalone-heading"><button className="text-link" onClick={() => openPage("home")}>← Back to SUNNET</button><div className="eyebrow">SELLER INTELLIGENCE STUDIO</div><h1>Meet <em>SUNNET AI.</em></h1><p>Analyse your business, plan marketing campaigns and prepare customer enquiry responses using your marketplace activity.</p></div>{!user ? <div className="auth-card"><h3>Sign in to access SUNNET AI</h3><button className="button" onClick={() => {setAuthMode("login");openPage("account");}}>Log in</button></div> : sellerVerified ? <Suspense fallback={<div className="component-loading">Loading SUNNET AI…</div>}><SunnetAI user={user}/></Suspense> : <div className="auth-card"><h3>Seller verification required</h3><p>Apply for seller verification to unlock SUNNET AI Business Studio. You can still browse and shop with your existing account.</p><button className="button" onClick={() => openPage("seller-verification")}>Apply for verification <ArrowRight size={15}/></button></div>}</section>}
      {page === "profile" && <section className="standalone-page profile-page"><div className="standalone-heading"><button className="text-link" onClick={() => openPage("home")}>← Back to SUNNET</button><div className="eyebrow">ACCOUNT SETTINGS</div><h1>My <em>profile.</em></h1><p>Manage the details connected to your SUNNET account.</p></div>{user ? <Suspense fallback={<div className="component-loading">Loading profile…</div>}><ProfilePanel user={user}/></Suspense> : <div className="auth-card"><h3>Sign in to view your profile</h3><button className="button" onClick={() => {setAuthMode("login");openPage("account");}}>Log in</button></div>}</section>}
      {page === "seller-verification" && <section className="standalone-page verification-page"><div className="standalone-heading"><button className="text-link" onClick={() => openPage("home")}>← Back to SUNNET</button><div className="eyebrow">SELLER ACCESS</div><h1>Seller <em>verification.</em></h1><p>One SUNNET account for buying and selling. Verification unlocks product listings and seller campaigns.</p></div>{!user ? <div className="auth-card"><h3>Sign in to continue</h3><button className="button" onClick={() => {setAuthMode("login");openPage("account");}}>Log in</button></div> : sellerVerified ? <div className="auth-card auth-success"><ShieldCheck size={30}/><h3>Your seller account is verified</h3><p>You can list products and access seller tools using this same account.</p><button className="button" onClick={() => openPage("home")}>Continue to SUNNET</button></div> : <div className="auth-card"><h3>Apply to become a verified seller</h3><p className="auth-footnote">Provide your business details. Our team will review your application before seller features are unlocked.</p>{verificationMessage && <div className="auth-message">{verificationMessage}</div>}{verificationError && <div className="auth-error" role="alert">{verificationError}</div>}<form className="auth-form" onSubmit={submitVerification}><label>Business or store name<input required minLength={2} maxLength={120} value={businessName} onChange={e=>setBusinessName(e.target.value)} placeholder="Your business name"/></label><label>Contact phone<input required type="tel" minLength={7} maxLength={24} value={businessPhone} onChange={e=>setBusinessPhone(e.target.value)} placeholder="e.g. 08012345678"/></label><label>Business type<input required minLength={2} maxLength={80} value={businessType} onChange={e=>setBusinessType(e.target.value)} placeholder="e.g. Fashion, electronics, groceries"/></label><button className="button auth-submit" type="submit" disabled={verificationBusy}>{verificationBusy ? "Submitting…" : "Submit verification request"} <ArrowRight size={16}/></button></form></div>}</section>}

      <footer><div className="footer-main"><a className="brand" href="#"><span className="brand-mark" aria-hidden="true"><span/></span><span>SUNNET</span></a><p>BUY. SELL. ADVERTISE. GROW.</p><span className="footer-note">A marketplace without borders.</span></div><div className="footer-bottom"><span>© {new Date().getFullYear()} SUNNET. All rights reserved.</span><span>Created with care by <a href="https://paxora.icu" target="_blank" rel="noreferrer">PAXORA</a>.</span><span className="system-status"><i/> {firebaseConfigured ? "FIREBASE CONFIGURED" : "FOUNDATION MODE"}</span></div></footer>
    </main>
  );
}

export default App;