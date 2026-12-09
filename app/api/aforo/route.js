import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { aplicarLectura, DIAS_RESUMEN, enZona, resumenSemanal } from '@/lib/aforo';
import { aforoLectura } from '@/lib/schemas';

// Turnstile ingestion (docs/design.md §5.4). Called once an hour by the simulator in
// GitHub Actions; a real gym's turnstile would call it the same way.

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Readings older than this are refused, so a stuck job cannot rewrite old history. */
const MAX_ANTIGUEDAD_MS = 48 * 60 * 60 * 1000;
/** The daily summary is recalculated by the first call after this hour (Madrid time). */
const HORA_RESUMEN = 3;

function digest(value) {
  return createHash('sha256').update(value).digest();
}

/** Constant-time comparison of the bearer token with the configured secret. */
function autorizado(request) {
  const secreto = process.env.AFORO_INGEST_SECRET;
  const cabecera = request.headers.get('authorization') ?? '';
  const token = cabecera.startsWith('Bearer ') ? cabecera.slice(7) : '';
  return Boolean(token) && timingSafeEqual(digest(token), digest(secreto));
}

async function registrar(db, { rocodromoId, hora, entradas, salidas }) {
  const gymRef = db.collection('rocodromos').doc(rocodromoId);
  const gym = await gymRef.get();
  const capacidad = gym.get('aforoCapacidad');
  if (!gym.exists || gym.get('tipo') !== 'demo' || !Number.isInteger(capacidad)) {
    return { rocodromoId, ok: false, error: 'gym_not_accepted' };
  }

  const inicio = new Date(hora);
  const zona = enZona(inicio);
  const diaRef = gymRef.collection('aforoDias').doc(zona.dia);

  await db.runTransaction(async (tx) => {
    const dia = await tx.get(diaRef);
    const horas = aplicarLectura(dia.get('horas') ?? {}, zona.hora, entradas, salidas, capacidad);
    tx.set(diaRef, {
      fecha: zona.dia,
      capacidad,
      fuente: 'simulado',
      horas,
      actualizadoEn: FieldValue.serverTimestamp(),
    });
  });

  return { rocodromoId, ok: true, dia: zona.dia, hora: zona.hora };
}

/** Recalculates the quiet-hours summary once a day per gym. */
async function resumirSiToca(db, rocodromoId, ahora) {
  const hoy = enZona(ahora);
  if (Number(hoy.hora) < HORA_RESUMEN) return false;

  const gymRef = db.collection('rocodromos').doc(rocodromoId);
  const resumenRef = gymRef.collection('aforoResumen').doc('semanal');
  const resumen = await resumenRef.get();
  const calculado = resumen.get('calculadoEn')?.toDate();
  if (calculado && enZona(calculado).dia === hoy.dia) return false;

  const dias = await gymRef.collection('aforoDias').orderBy('fecha', 'desc').limit(DIAS_RESUMEN).get();
  const docs = dias.docs.map((d) => d.data());
  await resumenRef.set({
    media: resumenSemanal(docs),
    diasMuestra: docs.length,
    fuente: 'simulado',
    calculadoEn: FieldValue.serverTimestamp(),
  });
  return true;
}

export async function POST(request) {
  if (!process.env.AFORO_INGEST_SECRET) {
    return NextResponse.json({ error: 'ingestion_disabled' }, { status: 503 });
  }
  if (!autorizado(request)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = aforoLectura.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }

  const ahora = new Date();
  const fueraDePlazo = parsed.data.lecturas.some(({ hora }) => {
    const t = new Date(hora).getTime();
    return t > ahora.getTime() || ahora.getTime() - t > MAX_ANTIGUEDAD_MS;
  });
  if (fueraDePlazo) {
    return NextResponse.json({ error: 'hour_out_of_range' }, { status: 400 });
  }

  const db = adminDb();
  try {
    const resultados = [];
    for (const lectura of parsed.data.lecturas) {
      const resultado = await registrar(db, lectura);
      if (resultado.ok) resultado.resumen = await resumirSiToca(db, lectura.rocodromoId, ahora);
      resultados.push(resultado);
    }
    const status = resultados.every((r) => r.ok) ? 200 : 207;
    return NextResponse.json({ resultados }, { status });
  } catch (error) {
    console.error('[api/aforo] write failed:', error?.code ?? error?.name ?? 'unknown');
    return NextResponse.json({ error: 'write_failed' }, { status: 500 });
  }
}
