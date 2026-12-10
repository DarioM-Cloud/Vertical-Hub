import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import styles from './migas.module.scss';

/**
 * Breadcrumbs, the same on every page: `items` from the home page down, `{ texto, href }` each,
 * the last one being the current page (no `href`). Wide screens get the whole trail; phones get a
 * single "back" link to the page above, which fits one line and works without JavaScript.
 * `sobreFoto` lightens the text for the gym page's cover photo.
 *
 * The back link goes to the parent page, not to the browser history: someone who arrives from a
 * search engine or a shared link would otherwise be sent out of the site.
 */
export default function Migas({ items, sobreFoto = false, className = '' }) {
  const padre = [...items].reverse().find((i) => i.href);

  return (
    <nav aria-label="Migas de pan" className={`${styles.migas} ${sobreFoto ? styles.sobreFoto : ''} ${className}`}>
      <ol className={styles.ruta}>
        {items.map((item, i) => {
          const ultimo = i === items.length - 1;
          return (
            <li key={item.href ?? item.texto}>
              {ultimo || !item.href
                ? <span aria-current={ultimo ? 'page' : undefined}>{item.texto}</span>
                : <Link href={item.href}>{item.texto}</Link>}
              {!ultimo && <ChevronRight size={14} aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
      {padre && (
        <Link href={padre.href} className={styles.volver}>
          <ChevronLeft size={18} aria-hidden="true" />
          <span><span className={styles.oculto}>Volver a </span>{padre.texto}</span>
        </Link>
      )}
    </nav>
  );
}

/** Starting crumbs shared by many pages. */
export const INICIO = { texto: 'Inicio', href: '/' };
export const ROCODROMOS = { texto: 'Rocódromos', href: '/#directorio' };
export const ESCALADORES = { texto: 'Escaladores', href: '/escaladores' };
