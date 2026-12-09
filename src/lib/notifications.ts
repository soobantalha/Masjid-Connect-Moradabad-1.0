"use client";

import { getToken, onMessage } from "firebase/messaging";
import { httpsCallable } from "firebase/functions";
import { functions, getWebMessaging, isFirebaseConfigured, VAPID_KEY } from "./firebase";

export async function enableVisitorNotifications(mosqueId?: string, locale = "en") {
  if (!isFirebaseConfigured || !functions) throw new Error("Firebase is not configured for this deployment.");
  if (!VAPID_KEY) throw new Error("Web push VAPID key is not configured.");
  if (!("Notification" in window) || !("serviceWorker" in navigator)) throw new Error("This browser does not support web push notifications.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notification permission was not granted.");
  const messaging = await getWebMessaging();
  if (!messaging) throw new Error("Firebase Messaging is not supported in this browser.");
  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  const token = await getToken(messaging, { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
  if (!token) throw new Error("FCM did not return a device token.");
  const subscribe = httpsCallable(functions, "subscribeVisitorNotifications");
  await subscribe({ token, mosqueId: mosqueId ?? null, locale, platform: "web" });
  onMessage(messaging, (payload) => {
    if (Notification.permission === "granted") {
      new Notification(payload.notification?.title ?? "Masjid Connect", { body: payload.notification?.body, icon: "/brand/mcm-icon-192.png", data: payload.data });
    }
  });
  return token;
}
