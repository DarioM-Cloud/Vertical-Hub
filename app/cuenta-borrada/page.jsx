import Link from 'next/link';
import styles from '@/components/templates/privacidad/privacidad.module.scss';

// Where "Borrar mi cuenta" lands (lib/actions/cuenta.js). Static and says nothing about who:
// anyone can open it, and by now there is no account left to show.
export const metadata = {
  title: 'Cuenta borrada · Vertical Hub',
  robots: { index: false, follow: false },
};

export default function CuentaBorradaPage() {
  return (
    <div className={styles.pagina}>
      <h1 className={styles.titulo}>Tu cuenta se ha borrado</h1>
      <section className={styles.bloque}>
        <p>
          Hemos borrado tu cuenta, tu perfil, tu cuadernillo, tu calendario con su enlace privado y tus
          seguimientos. Tu sesión se ha cerrado en todos tus dispositivos.
        </p>
        <p>Si te suscribiste a tu calendario privado desde otra aplicación, ya no recibirá eventos: puedes quitarlo de allí.</p>
      </section>
      <p className={styles.volver}><Link href="/">Volver al inicio</Link></p>
    </div>
  );
}
