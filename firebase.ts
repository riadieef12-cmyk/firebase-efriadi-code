/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, collection, doc, onSnapshot, setDoc, getDoc } from 'firebase/firestore';
import { getAuth, signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, User } from 'firebase/auth';

export interface FirebaseConnection {
  db: any;
  auth: any;
  googleProvider: any;
  providers: {
    collection: typeof collection;
    doc: typeof doc;
    onSnapshot: typeof onSnapshot;
    setDoc: typeof setDoc;
    getDoc: typeof getDoc;
    signInWithPopup: typeof signInWithPopup;
    signOut: typeof signOut;
    onAuthStateChanged: typeof onAuthStateChanged;
  };
}

let connection: FirebaseConnection | null = null;

export async function getFirebaseConnection(): Promise<FirebaseConnection | null> {
  if (connection) {
    return connection;
  }

  try {
    // Attempt to fetch configuration dynamically to prevent static import failures
    const response = await fetch('/firebase-applet-config.json');
    if (!response.ok) {
      return null;
    }
    const config = await response.json();
    if (!config || !config.apiKey) {
      return null;
    }

    const app = getApps().length === 0 ? initializeApp(config) : getApp();
    const db = getFirestore(app);
    const auth = getAuth(app);
    const googleProvider = new GoogleAuthProvider();

    connection = {
      db,
      auth,
      googleProvider,
      providers: {
        collection,
        doc,
        onSnapshot,
        setDoc,
        getDoc,
        signInWithPopup,
        signOut,
        onAuthStateChanged,
      },
    };

    return connection;
  } catch (error) {
    console.warn('Firebase config loading failed. App is running in Local Simulation mode.', error);
    return null;
  }
}
