import { applicationDefault, cert, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

// Server-side Firebase. Never import this from a client component.
//
// Service account, in this order:
// 1. FIREBASE_SERVICE_ACCOUNT_BASE64: the whole JSON file in base64 (Vercel environment variable).
// 2. GOOGLE_APPLICATION_CREDENTIALS: path to the JSON file, kept outside the repository (local).
function serviceAccount() {
  const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (!encoded) return applicationDefault();

  return cert(JSON.parse(Buffer.from(encoded, 'base64').toString('utf8')));
}

// Initialised on first use, so importing this module during the build needs no service account.
function adminApp() {
  if (getApps().length > 0) return getApp();

  return initializeApp({
    credential: serviceAccount(),
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  });
}

export const adminAuth = () => getAuth(adminApp());
export const adminDb = () => getFirestore(adminApp());
