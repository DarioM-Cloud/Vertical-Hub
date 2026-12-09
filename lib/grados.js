// Climbing grades. Every route stores ONE canonical grade, decided by the modality of its wall:
//   boulder   → Fontainebleau, upper case ("6A+")
//   deportiva → French sport scale, lower case ("6a+")
// The V (Hueco) scale exists only for boulders and is never stored: it is a display label,
// computed from the Fontainebleau grade when the climber prefers it. Rope routes have no V grade.

export const MODALIDADES_MURO = ['boulder', 'deportiva'];
export const PREFERENCIAS = ['francesa', 'v'];

/** Fontainebleau boulder grades, easiest first. */
export const FONT = [
  '3', '4', '4+', '5', '5+',
  '6A', '6A+', '6B', '6B+', '6C', '6C+',
  '7A', '7A+', '7B', '7B+', '7C', '7C+',
  '8A', '8A+', '8B', '8B+', '8C', '8C+', '9A',
];

/** French sport grades, easiest first. */
export const FRANCESA = [
  '3', '4', '4+', '5a', '5a+', '5b', '5b+', '5c', '5c+',
  '6a', '6a+', '6b', '6b+', '6c', '6c+',
  '7a', '7a+', '7b', '7b+', '7c', '7c+',
  '8a', '8a+', '8b', '8b+', '8c', '8c+',
  '9a', '9a+', '9b', '9b+', '9c',
];

// Usual Fontainebleau ↔ V correspondence. It is approximate: the V scale has fewer steps,
// so several Font grades share one V grade, and the reverse picks the lowest Font grade.
const FONT_A_V = {
  3: 'VB', 4: 'V0', '4+': 'V0', 5: 'V1', '5+': 'V2',
  '6A': 'V3', '6A+': 'V3', '6B': 'V4', '6B+': 'V4', '6C': 'V5', '6C+': 'V5',
  '7A': 'V6', '7A+': 'V7', '7B': 'V8', '7B+': 'V8', '7C': 'V9', '7C+': 'V10',
  '8A': 'V11', '8A+': 'V12', '8B': 'V13', '8B+': 'V14', '8C': 'V15', '8C+': 'V16', '9A': 'V17',
};

/** V grades, easiest first, each with the Font grade it is stored as. */
export const V = Object.entries(FONT_A_V).reduce((lista, [font, v]) => {
  if (!lista.some((x) => x.v === v)) lista.push({ v, font });
  return lista;
}, []).sort((a, b) => FONT.indexOf(a.font) - FONT.indexOf(b.font));

const V_A_FONT = Object.fromEntries(V.map(({ v, font }) => [v, font]));

// Old UIAA-style Roman numerals found in imported data, read as French sport grades.
const UIAA_A_FRANCESA = {
  III: '3', 'III+': '3', 'IV-': '4', IV: '4', 'IV+': '4+',
  'V-': '5a', V: '5a', 'V+': '5b', 'VI-': '5c', VI: '5c+', 'VI+': '6a',
};

/**
 * Reads a grade written in any scale. Returns { escala, grado } with the grade spelled as its
 * scale spells it, or null. "4", "4+", "5" and "5+" exist in both Font and French: they come
 * back as escala 'numero', and the wall's modality decides.
 */
export function leerGrado(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return null;
  const v = /^v(b|\d{1,2})$/i.exec(t);
  if (v) {
    const grado = `V${v[1].toUpperCase()}`;
    return V_A_FONT[grado] ? { escala: 'v', grado } : null;
  }
  const romano = t.toUpperCase();
  if (UIAA_A_FRANCESA[romano]) return { escala: 'uiaa', grado: romano };
  if (/^[3-5]\+?$/.test(t)) return { escala: 'numero', grado: t };
  const letra = /^([3-9])([abc])(\+?)$/i.exec(t);
  if (!letra) return null;
  // Below 5 both scales only use the number: 4a and 4b read as 4, 4c as 4+.
  if (letra[1] === '3') return { escala: 'numero', grado: '3' };
  if (letra[1] === '4') return { escala: 'numero', grado: letra[2].toLowerCase() === 'c' || letra[3] ? '4+' : '4' };
  const mayuscula = letra[2] === letra[2].toUpperCase();
  return mayuscula
    ? { escala: 'font', grado: `${letra[1]}${letra[2]}${letra[3]}` }
    : { escala: 'francesa', grado: `${letra[1]}${letra[2]}${letra[3]}` };
}

/** Any grade as a Fontainebleau grade, or null if it cannot be read. */
export function aFont(texto) {
  const g = leerGrado(texto);
  if (!g) return null;
  if (g.escala === 'v') return V_A_FONT[g.grado];
  if (g.escala === 'numero') return FONT.includes(g.grado) ? g.grado : null;
  const francesa = g.escala === 'uiaa' ? UIAA_A_FRANCESA[g.grado] : g.grado;
  if (g.escala === 'font') return FONT.includes(g.grado) ? g.grado : null;
  // French sport → Font: same label from 6a up; the 5s collapse into Font 5 and 5+.
  if (/^[3-4]\+?$/.test(francesa)) return francesa;
  if (['5a', '5a+', '5b'].includes(francesa)) return '5';
  if (['5b+', '5c', '5c+'].includes(francesa)) return '5+';
  const font = francesa.toUpperCase();
  return FONT.includes(font) ? font : null;
}

/** Any grade as a French sport grade, or null if it cannot be read. */
export function aFrancesa(texto) {
  const g = leerGrado(texto);
  if (!g) return null;
  if (g.escala === 'francesa') return FRANCESA.includes(g.grado) ? g.grado : null;
  if (g.escala === 'uiaa') return UIAA_A_FRANCESA[g.grado];
  const font = g.escala === 'v' ? V_A_FONT[g.grado] : g.grado;
  if (font === '5') return '5b';
  if (font === '5+') return '5c';
  const francesa = font.toLowerCase();
  return FRANCESA.includes(francesa) ? francesa : null;
}

/** The canonical grade for a wall of this modality, or null. */
export function canonico(texto, modalidad) {
  return modalidad === 'boulder' ? aFont(texto) : aFrancesa(texto);
}

/** Whether a grade is already canonical for a wall of this modality. */
export function esCanonico(grado, modalidad) {
  return (modalidad === 'boulder' ? FONT : FRANCESA).includes(grado);
}

/** The label to show: V for boulders when the climber prefers it, the stored grade otherwise. */
export function etiquetaGrado(grado, modalidad, preferencia = 'francesa') {
  if (modalidad === 'boulder' && preferencia === 'v') return FONT_A_V[grado] ?? grado;
  return grado;
}

/** Options for a grade picker: `valor` is what gets stored, `etiqueta` what the climber reads. */
export function opcionesGrado(modalidad, preferencia = 'francesa') {
  if (modalidad === 'boulder' && preferencia === 'v') return V.map(({ v, font }) => ({ valor: font, etiqueta: v }));
  return (modalidad === 'boulder' ? FONT : FRANCESA).map((g) => ({ valor: g, etiqueta: g }));
}

/** Sort key of a canonical grade within its modality; unknown grades go last. */
export function valorGrado(grado, modalidad) {
  const i = (modalidad === 'boulder' ? FONT : FRANCESA).indexOf(grado);
  return i === -1 ? Number.POSITIVE_INFINITY : i;
}

/** Lowest and highest canonical grade of one wall's routes, or null when there are none. */
export function rangoGrados(grados, modalidad) {
  const ordenados = grados
    .filter((g) => esCanonico(g, modalidad))
    .sort((a, b) => valorGrado(a, modalidad) - valorGrado(b, modalidad));
  return ordenados.length ? { gradoMin: ordenados[0], gradoMax: ordenados.at(-1) } : null;
}

/**
 * Modality of a wall from the grades its routes were written in, for imported data that never
 * said: mostly V or Font grades means boulder, anything else rope. A tie goes to boulder.
 */
export function modalidadPorGrados(grados) {
  let bloque = 0;
  let cuerda = 0;
  for (const texto of grados) {
    const g = leerGrado(texto);
    if (!g || g.escala === 'numero') continue;
    if (g.escala === 'v' || g.escala === 'font') bloque += 1;
    else cuerda += 1;
  }
  return cuerda > bloque ? 'deportiva' : 'boulder';
}
