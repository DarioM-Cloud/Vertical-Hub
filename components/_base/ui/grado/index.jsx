'use client';

import { useEscala } from '@/hooks/useEscala';
import { etiquetaGrado } from '@/lib/grados';

/** A grade in the scale the climber chose (V or French for boulders; always French on rope). */
export default function Grado({ grado, modalidad }) {
  const [escala] = useEscala();
  return <>{etiquetaGrado(grado, modalidad, escala)}</>;
}

/** "6A a 7B" or one grade when both ends match. */
export function RangoGrado({ rango, modalidad }) {
  const [escala] = useEscala();
  if (!rango) return null;
  const min = etiquetaGrado(rango.gradoMin, modalidad, escala);
  const max = etiquetaGrado(rango.gradoMax, modalidad, escala);
  return <>{min === max ? min : `${min} a ${max}`}</>;
}
