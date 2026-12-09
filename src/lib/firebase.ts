"use client";

import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getFunctions, type Functions } from "firebase/functions";
import { getMessaging, isSupported, type Messaging } from "firebase/messaging";

import { publicFirebaseConfig, isFirebaseConfigured, isDemoMode } from "./env";

const firebaseConfig = publicFirebaseConfig;

export { isFirebaseConfigured, isDemoMode };

let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let db: Firestore | undefined;
let functions: Functions | undefined;

if (isFirebaseConfigured) {
  app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  functions = getFunctions(app, "asia-south1");
}

export { app, auth, db, functions };

export async function getWebMessaging(): Promise<Messaging | null> {
  if (!app || typeof window === "undefined" || !(await isSupported())) return null;
  return getMessaging(app);
}

export const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
