'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { auth, db } from '@/lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { safeNextPath } from '@/lib/session-cookie';
import LoginTemplate from '@/components/templates/login';
import Loader from '@/components/_base/ui/loader';

function LoginContent() {
  const { login, logout } = useAuth();
  const router = useRouter();
  const nextPath = safeNextPath(useSearchParams().get('next'));
  const [error, setError] = useState('');

  const handleLogin = async (email, password) => {
    try {
      setError('');
      await login(email, password);

      if (auth.currentUser) {
        const userDoc = await getDoc(doc(db, 'usuarios', auth.currentUser.uid));
        if (userDoc.exists() && userDoc.data().bloqueado) {
          await logout();
          setError('Su usuario ha sido bloqueado.');
          return;
        }
      }

      // Back to the page the proxy sent the user away from.
      router.push(nextPath);
      router.refresh();
    } catch {
      setError('Correo o contraseña incorrectos.');
    }
  };

  return <LoginTemplate onLogin={handleLogin} error={error} />;
}

export default function LoginPage() {
  return (
    <Suspense fallback={<Loader />}>
      <LoginContent />
    </Suspense>
  );
}
