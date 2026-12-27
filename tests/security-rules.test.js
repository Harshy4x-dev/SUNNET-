import { readFile } from "node:fs/promises";
import { after, before, beforeEach, test } from "node:test";
import { strict as assert } from "node:assert";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { ref, uploadBytes } from "firebase/storage";

const projectId = "demo-sunnet-security";
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: await readFile("firestore.rules", "utf8"),
    },
    storage: {
      host: "127.0.0.1",
      port: 9199,
      rules: await readFile("storage.rules", "utf8"),
    },
  });
});

after(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
});

function profile(uid, email) {
  return {
    uid,
    email,
    displayName: "SUNNET User",
    role: "buyer",
    status: "active",
    emailVerified: true,
    countryCode: "NG",
    countryName: "Nigeria",
    sellerVerification: "unverified",
    photoURL: "",
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

async function seedVerifiedSeller(uid) {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", uid), {
      ...profile(uid, uid + "@example.com"),
      sellerVerification: "verified",
    });
  });
}

test("verified user can create only their own buyer profile", async () => {
  const uid = "verified-buyer";
  const db = env.authenticatedContext(uid, {
    email: uid + "@example.com",
    email_verified: true,
  }).firestore();

  await assertSucceeds(setDoc(doc(db, "users", uid), profile(uid, uid + "@example.com")));
  await assertFails(setDoc(doc(db, "users", "another-user"), profile("another-user", "other@example.com")));
});

test("profile creation rejects invalid or oversized country names", async () => {
  for (const [uid, countryName] of [
    ["country-name-long", "N".repeat(81)],
    ["country-name-number", 123],
  ]) {
    const db = env.authenticatedContext(uid, {
      email: uid + "@example.com",
      email_verified: true,
    }).firestore();
    await assertFails(setDoc(doc(db, "users", uid), {
      ...profile(uid, uid + "@example.com"),
      countryName,
    }));
  }
});

test("unverified user cannot create a profile", async () => {
  const uid = "unverified-buyer";
  const db = env.authenticatedContext(uid, {
    email: uid + "@example.com",
    email_verified: false,
  }).firestore();

  await assertFails(setDoc(doc(db, "users", uid), profile(uid, uid + "@example.com")));
});

test("user cannot promote their role or change protected account fields", async () => {
  const uid = "protected-user";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", uid), profile(uid, uid + "@example.com"));
  });
  const db = env.authenticatedContext(uid, {
    email: uid + "@example.com",
    email_verified: true,
  }).firestore();

  await assertFails(updateDoc(doc(db, "users", uid), { role: "admin" }));
  await assertFails(updateDoc(doc(db, "users", uid), { status: "suspended" }));
});

test("user phone number is limited to 24 characters", async () => {
  const uid = "phone-user";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", uid), profile(uid, uid + "@example.com"));
  });
  const db = env.authenticatedContext(uid, {
    email: uid + "@example.com",
    email_verified: true,
  }).firestore();

  await assertSucceeds(updateDoc(doc(db, "users", uid), { phoneNumber: "+2348012345678" }));
  await assertFails(updateDoc(doc(db, "users", uid), { phoneNumber: "1".repeat(25) }));
});

test("unrelated users cannot read another user's private profile", async () => {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", "profile-owner"), profile("profile-owner", "owner@example.com"));
  });
  const db = env.authenticatedContext("other-user", {
    email: "other@example.com",
    email_verified: true,
  }).firestore();

  await assertFails(getDoc(doc(db, "users", "profile-owner")));
});

test("clients cannot create orders or checkout sessions", async () => {
  const uid = "buyer-order";
  const db = env.authenticatedContext(uid, {
    email: uid + "@example.com",
    email_verified: true,
  }).firestore();

  await assertFails(setDoc(doc(db, "orders", "client-order"), { buyerUid: uid, totalMinor: 1000 }));
  await assertFails(setDoc(doc(db, "checkoutSessions", "client-session"), { buyerUid: uid }));
});

test("only verified sellers can create pending-review listings", async () => {
  const sellerUid = "verified-seller";
  await seedVerifiedSeller(sellerUid);
  const db = env.authenticatedContext(sellerUid, {
    email: sellerUid + "@example.com",
    email_verified: true,
  }).firestore();

  await assertSucceeds(setDoc(doc(db, "listings", "seller-listing"), {
    sellerUid,
    title: "Test listing",
    description: "A valid test listing",
    categoryId: "electronics",
    price: { currency: "NGN", amountMinor: 150000 },
    inventoryCount: 2,
    condition: "new",
    imageUrls: ["https://res.cloudinary.com/demo/image/upload/test.png"],
    status: "pending_review",
    countryCode: "NG",
    city: "Lagos",
    createdAt: new Date(),
    updatedAt: new Date(),
  }));

  const buyerUid = "unverified-seller";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", buyerUid), profile(buyerUid, buyerUid + "@example.com"));
  });
  const buyerDb = env.authenticatedContext(buyerUid, {
    email: buyerUid + "@example.com",
    email_verified: true,
  }).firestore();
  await assertFails(setDoc(doc(buyerDb, "listings", "buyer-listing"), {
    sellerUid: buyerUid,
    title: "Invalid listing",
    description: "Buyer must not list",
    categoryId: "electronics",
    price: { currency: "NGN", amountMinor: 150000 },
    inventoryCount: 1,
    condition: "new",
    imageUrls: ["https://res.cloudinary.com/demo/image/upload/test.png"],
    status: "pending_review",
    countryCode: "NG",
    city: "Lagos",
  }));
});


test("seller verification requests enforce field length limits on create and resubmission", async () => {
  const uid = "seller-application-user";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", uid), profile(uid, uid + "@example.com"));
  });
  const db = env.authenticatedContext(uid, {
    email: uid + "@example.com",
    email_verified: true,
  }).firestore();
  const requestRef = doc(db, "sellerVerificationRequests", uid);
  const valid = {
    uid,
    businessName: "Example Store",
    phone: "+2348012345678",
    businessType: "Retail",
    status: "pending",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  await assertSucceeds(setDoc(requestRef, valid));
  await assertFails(setDoc(doc(db, "sellerVerificationRequests", "oversized"), {
    ...valid,
    uid: "oversized",
    businessName: "B".repeat(121),
  }));

  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "sellerVerificationRequests", uid), {
      ...valid,
      status: "rejected",
    });
  });
  await assertFails(updateDoc(requestRef, { businessName: "B".repeat(121), status: "pending" }));
  await assertFails(updateDoc(requestRef, { phone: "1".repeat(25), status: "pending" }));
  await assertFails(updateDoc(requestRef, { businessType: "T".repeat(81), status: "pending" }));
});

test("profile photo writes through Firebase Storage are always denied", async () => {
  const uid = "photo-owner";
  const storage = env.authenticatedContext(uid, {
    email: uid + "@example.com",
    email_verified: true,
  }).storage();

  await assertFails(uploadBytes(
    ref(storage, "profile-photos/" + uid + "/avatar.png"),
    new Uint8Array([137, 80, 78, 71]),
    { contentType: "image/png" },
  ));
});

test("verified sellers can upload allowed listing images; buyers cannot", async () => {
  const sellerUid = "storage-seller";
  await seedVerifiedSeller(sellerUid);
  const sellerStorage = env.authenticatedContext(sellerUid, {
    email: sellerUid + "@example.com",
    email_verified: true,
  }).storage();

  await assertSucceeds(uploadBytes(
    ref(sellerStorage, "listing-images/" + sellerUid + "/image.png"),
    new Uint8Array([137, 80, 78, 71]),
    { contentType: "image/png" },
  ));

  const buyerUid = "storage-buyer";
  const buyerStorage = env.authenticatedContext(buyerUid, {
    email: buyerUid + "@example.com",
    email_verified: true,
  }).storage();
  await assertFails(uploadBytes(
    ref(buyerStorage, "listing-images/" + buyerUid + "/image.png"),
    new Uint8Array([137, 80, 78, 71]),
    { contentType: "image/png" },
  ));
});

test("listing image upload rejects files at or above 5 MB and unsupported MIME types", async () => {
  const uid = "storage-limit-seller";
  await seedVerifiedSeller(uid);
  const storage = env.authenticatedContext(uid, {
    email: uid + "@example.com",
    email_verified: true,
  }).storage();

  await assertFails(uploadBytes(
    ref(storage, "listing-images/" + uid + "/too-large.png"),
    new Uint8Array(5 * 1024 * 1024),
    { contentType: "image/png" },
  ));
  await assertFails(uploadBytes(
    ref(storage, "listing-images/" + uid + "/unsupported.svg"),
    new Uint8Array([60, 115, 118, 103, 62]),
    { contentType: "image/svg+xml" },
  ));
});

test("profile photo URLs must use the trusted HTTPS Cloudinary host", async () => {
  const uid = "photo-url-user";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", uid), profile(uid, uid + "@example.com"));
  });
  const db = env.authenticatedContext(uid, {
    email: uid + "@example.com",
    email_verified: true,
  }).firestore();

  await assertFails(updateDoc(doc(db, "users", uid), {
    photoURL: "https://untrusted.example/avatar.png",
  }));
  await assertSucceeds(updateDoc(doc(db, "users", uid), {
    photoURL: "https://res.cloudinary.com/sunnet/image/upload/v1/avatar.png",
  }));
});

test("profile updates reject unvalidated default address data until an address schema is implemented", async () => {
  const uid = "default-address-user";
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", uid), profile(uid, uid + "@example.com"));
  });
  const db = env.authenticatedContext(uid, {
    email: uid + "@example.com",
    email_verified: true,
  }).firestore();

  await assertFails(updateDoc(doc(db, "users", uid), {
    defaultAddress: { arbitrary: "unvalidated user-controlled data" },
  }));
});
