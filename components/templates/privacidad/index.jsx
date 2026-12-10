import Link from 'next/link';
import Migas, { INICIO } from '@/components/_base/ui/migas';
import styles from './privacidad.module.scss';

// Bump the date whenever the text changes: users see which version they read.
const ACTUALIZADA = '10 de diciembre de 2026';
const CONTACTO_URL = 'https://github.com/DarioM-Cloud';

// The address comes from the environment (Vercel), so it never lives in the public repository.
// The page is static: a change needs a redeploy. Without it, the GitHub profile is the contact.
function contactoEmail() {
  const email = (process.env.CONTACTO_EMAIL ?? '').trim();
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) ? email : null;
}

/** Minimal privacy notice (GDPR art. 13) for the demo. Server component. */
export default function Privacidad() {
  const email = contactoEmail();
  return (
    <div className={styles.pagina}>
      <Migas items={[INICIO, { texto: 'Privacidad' }]} />
      <h1 className={styles.titulo}>Política de privacidad</h1>
      <p className={styles.fecha}>Última actualización: {ACTUALIZADA}</p>

      <p className={styles.aviso}>
        Vertical Hub es un <strong>proyecto de demostración</strong> de un portfolio personal, sin fines
        comerciales. Los rocódromos marcados como «Ejemplo» son ficticios.
      </p>

      <section className={styles.bloque}>
        <h2>Quién trata tus datos</h2>
        <p>
          El responsable es el autor del proyecto, Dario, a título personal.{' '}
          {email ? (
            <>Puedes escribir a <a href={`mailto:${email}`}>{email}</a>.</>
          ) : (
            <>Puedes contactar a través de{' '}
              <a href={CONTACTO_URL} target="_blank" rel="noopener noreferrer">su perfil de GitHub</a>.</>
          )}
        </p>
      </section>

      <section className={styles.bloque}>
        <h2>Qué datos guardamos</h2>
        <ul>
          <li><strong>Cuenta:</strong> correo electrónico y contraseña (cifrada por Firebase Authentication), o tu cuenta de Google si entras con ella.</li>
          <li><strong>Perfil:</strong> el nombre y, si los rellenas, la biografía, la ubicación, el rocódromo habitual y la modalidad favorita.</li>
          <li><strong>Cuadernillo de ascensiones:</strong> las vías que apuntas, con su grado, el estilo, los intentos y la fecha. Con ellas se calcula tu nivel.</li>
          <li><strong>Seguimientos:</strong> a quién sigues, quién te sigue y las solicitudes pendientes.</li>
          <li><strong>Mi calendario:</strong> los eventos que guardas y, si lo creas, un enlace privado para verlos en tu app de calendario. Del enlace guardamos solo una huella cifrada (un hash), no el enlace.</li>
          <li><strong>Datos técnicos:</strong> la dirección IP y los registros que generan los servidores al visitar la web.</li>
        </ul>
        <p>No hay publicidad, analítica de terceros ni venta de datos. El aforo que se muestra son recuentos por hora sin relación con ninguna persona.</p>
      </section>

      <section className={styles.bloque}>
        <h2>Quién ve tu perfil</h2>
        <ul>
          <li><strong>Nadie sin cuenta.</strong> Las páginas de escaladores solo se abren con la sesión iniciada y los buscadores no las indexan.</li>
          <li><strong>Perfil privado (así empieza el tuyo):</strong> los demás escaladores ven solo tu nombre. Tu nivel, tu progreso, tu cuadernillo y el resto del perfil, solo quien aceptes.</li>
          <li><strong>Perfil público:</strong> cualquier escalador con cuenta ve tu perfil, tu nivel, tu progreso y tu cuadernillo, y puede seguirte sin pedírtelo.</li>
          <li>Si sigues a alguien o le pides seguirle, esa persona ve tu nombre en sus seguidores o en sus solicitudes.</li>
          <li><strong>Tu calendario no lo ve nadie más,</strong> aunque tu perfil sea público: dice dónde vas a estar y cuándo. Solo quien tenga tu enlace privado ve tus eventos guardados; puedes desactivarlo o cambiarlo cuando quieras.</li>
        </ul>
        <p>
          Tu correo no se muestra nunca. Puedes cambiar entre público y privado, quitar seguidores y dejar de
          seguir a alguien cuando quieras desde tu perfil.
        </p>
      </section>

      <section className={styles.bloque}>
        <h2>Para qué y con qué base</h2>
        <ul>
          <li><strong>Darte una cuenta y guardar tu perfil, tu cuadernillo y tu calendario:</strong> ejecución del servicio que pides al registrarte (art. 6.1.b RGPD).</li>
          <li><strong>Mostrar tu perfil a otros escaladores y gestionar los seguimientos,</strong> según la privacidad que elijas: ejecución del servicio que activas tú (art. 6.1.b RGPD).</li>
          <li><strong>Mostrar el mapa y mantener la web segura:</strong> interés legítimo (art. 6.1.f RGPD).</li>
        </ul>
      </section>

      <section className={styles.bloque}>
        <h2>Quién más los recibe</h2>
        <ul>
          <li><strong>Google (Firebase):</strong> autenticación y base de datos. La base de datos está en la UE (Países Bajos).</li>
          <li><strong>Vercel:</strong> alojamiento de la web.</li>
          <li><strong>OpenStreetMap Foundation:</strong> sirve las teselas del mapa y recibe tu dirección IP al cargarlas. No pone cookies.</li>
        </ul>
        <p>
          Google y Vercel pueden tratar datos en Estados Unidos. Ambas están adheridas al Marco de Privacidad de
          Datos UE-EE. UU. y ofrecen cláusulas contractuales tipo de la Comisión Europea.
        </p>
      </section>

      <section className={styles.bloque}>
        <h2>Cuánto tiempo</h2>
        <p>Mientras tengas la cuenta. Si la borras, se eliminan en el momento la cuenta, el perfil, el cuadernillo, el calendario con su enlace privado y los seguimientos en los dos sentidos.</p>
        <p>
          El registro de cambios guarda tu identificador interno si gestionas un rocódromo o la web (junto a lo que
          publicaste o borraste) o si un administrador cambió tu rol o bloqueó tu cuenta, para saber quién hizo cada
          cambio (interés legítimo, art. 6.1.f RGPD). Se conserva al borrar la cuenta, pero ese identificador ya no
          lleva a tu nombre, tu correo ni ningún otro dato de tu perfil.
        </p>
      </section>

      <section className={styles.bloque}>
        <h2>Cookies</h2>
        <p>
          Solo se usa la cookie <code>__session</code>, que mantiene la sesión iniciada, y el almacenamiento local
          que Firebase necesita para iniciar sesión. Son estrictamente necesarias, así que no piden consentimiento.
        </p>
      </section>

      <section className={styles.bloque}>
        <h2>Tus derechos</h2>
        <p>
          Desde <Link href="/perfil#tu-cuenta">tu perfil</Link>, en «Tu cuenta», puedes descargar todos tus datos en un
          archivo y borrar tu cuenta tú mismo. También puedes pedir acceso, rectificación, supresión, oposición,
          limitación y portabilidad por el contacto de arriba. Si crees que no se han atendido bien, puedes reclamar ante la{' '}
          <a href="https://www.aepd.es" target="_blank" rel="noopener noreferrer">Agencia Española de Protección de Datos</a>.
        </p>
      </section>

      <p className={styles.volver}><Link href="/">Volver al inicio</Link></p>
    </div>
  );
}
