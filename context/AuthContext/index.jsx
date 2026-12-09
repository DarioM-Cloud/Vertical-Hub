'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { auth, db } from '@/lib/firebase';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';

const AuthContext = createContext(null);

// The one session provider for the whole app (docs/design.md §5 and §7.2).
// Roles come from the token's custom claims, which only the server can set; the profile document
// adds display data (name, photo, bio) and is never trusted for permissions.
function buildUser(firebaseUser, claims, profile) {
  const rol = typeof claims.rol === 'string' ? claims.rol : null;
  return {
    ...profile,
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    emailVerified: firebaseUser.emailVerified,
    displayName: firebaseUser.displayName,
    photoURL: firebaseUser.photoURL,
    rol,
    isSuperAdmin: rol === 'superadmin',
    isRocoAdmin: rol === 'staff',
    adminRocoId: rol === 'staff' ? claims.rocodromoId ?? null : null,
  };
}

async function postJson(url, body) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
}

// Turns the fresh sign-in into the httpOnly session cookie the server reads.
async function startServerSession(firebaseUser) {
  const idToken = await firebaseUser.getIdToken();
  const response = await postJson('/api/session', { idToken });
  if (!response.ok) {
    await signOut(auth);
    throw new Error('session_failed');
  }
}

async function endServerSession() {
  try {
    await postJson('/api/session/logout');
  } finally {
    await signOut(auth);
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribeProfile = () => {};
    // onAuthStateChanged does not cancel a callback that is still awaiting; each event gets a number
    // and only the latest one may subscribe or set state (sign-out during loading, account switch).
    let latestEvent = 0;

    const unsubscribeAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      const event = ++latestEvent;
      unsubscribeProfile();
      unsubscribeProfile = () => {};

      if (!firebaseUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      let claims = {};
      try {
        ({ claims } = await firebaseUser.getIdTokenResult());
      } catch {
        // Offline: no role until the token can be read again, but the app still renders.
      }
      if (event !== latestEvent) return;

      unsubscribeProfile = onSnapshot(
        doc(db, 'usuarios', firebaseUser.uid),
        (snapshot) => {
          if (event !== latestEvent) return;
          const profile = snapshot.exists() ? snapshot.data() : {};
          if (profile.bloqueado) {
            endServerSession();
            return;
          }
          setUser(buildUser(firebaseUser, claims, profile));
          setLoading(false);
        },
        () => {
          if (event !== latestEvent) return;
          // Without a readable profile the user is still signed in, just with no display data.
          setUser(buildUser(firebaseUser, claims, {}));
          setLoading(false);
        },
      );
    });

    return () => {
      unsubscribeProfile();
      unsubscribeAuth();
    };
  }, []);

  const login = async (email, password) => {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    await startServerSession(credential.user);
    return credential;
  };

  const register = async (email, password, nombre) => {
    const { user: firebaseUser } = await createUserWithEmailAndPassword(auth, email, password);

    // Only the fields firestore.rules accepts on create: the email stays in Firebase Auth,
    // and creadoEn must be the server's time.
    await setDoc(doc(db, 'usuarios', firebaseUser.uid), {
      nombre,
      bio: '¡Nuevo escalador en la comunidad!',
      gradoMax: '-',
      esPrivado: true,
      creadoEn: serverTimestamp(),
    });

    await startServerSession(firebaseUser);
    return firebaseUser;
  };

  const logout = () => endServerSession();

  const resetPassword = (email) => sendPasswordResetEmail(auth, email);

  return (
    <AuthContext.Provider value={{ user, login, register, logout, resetPassword, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
