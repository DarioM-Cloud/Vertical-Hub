'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import RegisterTemplate from '@/components/templates/register';

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [error, setError] = useState('');

  const handleRegister = async (email, password, confirmPassword, nombre) => {
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    // Minimum agreed in docs/design.md §5.1; Firebase Auth's password policy enforces it on the server too.
    if (password.length < 10) {
      setError('La contraseña debe tener al menos 10 caracteres.');
      return;
    }

    try {
      setError('');
      await register(email, password, nombre);
      router.push('/perfil');
    } catch (err) {
      // The account exists but the server session failed: signing in again is enough.
      if (err?.message === 'session_failed') {
        setError('Cuenta creada, pero no se pudo iniciar sesión. Entra desde "Iniciar sesión".');
        return;
      }
      setError('Error al crear la cuenta. El correo podría estar en uso.');
    }
  };

  return <RegisterTemplate onRegister={handleRegister} error={error} />;
}