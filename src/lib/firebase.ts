import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { getAnalytics, isSupported } from "firebase/analytics";

// SUNNET's public Firebase web configuration. Environment variables can
// override these defaults for preview/production environments.
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "AIzaSyBDAfh5NfQq_wkSskjox385mfyMi49kvcg",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "sunnet-209ed.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "sunnet-209ed",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "sunnet-209ed.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "738471905771",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:738471905771:web:357aee0c406f0a7e29b1ae",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "G-5GZL3ZG65P"
};

export const firebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId);
export const app: FirebaseApp | null = firebaseConfigured
  ? (getApps()[0] ?? initializeApp(config))
  : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const storage = app ? getStorage(app) : null;

// Analytics is optional and only initializes in supported browser environments.
export const analyticsReady = app
  ? isSupported().then((supported) => supported ? getAnalytics(app) : null).catch(() => null)
  : Promise.resolve(null);
