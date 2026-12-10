// Labels and messages of the climber pages, in one place so every screen says the same thing.

export const ESTILOS = [
  { id: 'a_vista', texto: 'A vista', ayuda: 'A la primera, sin información previa' },
  { id: 'flash', texto: 'Flash', ayuda: 'A la primera, sabiendo cómo era' },
  { id: 'encadenada', texto: 'Encadenada', ayuda: 'Sin caídas, tras haberla probado antes' },
  { id: 'pegues', texto: 'Con pegues', ayuda: 'Con caídas o descansos: no cuenta para el nivel' },
];

export const ESTILO_TEXTO = Object.fromEntries(ESTILOS.map((e) => [e.id, e.texto]));

export const MODALIDAD_TEXTO = { boulder: 'Bloque', deportiva: 'Cuerda', ambas: 'Bloque y cuerda' };

export const ERRORES = {
  unauthenticated: 'Tu sesión ha caducado. Vuelve a iniciar sesión.',
  bad_request: 'Revisa los campos marcados.',
  future_date: 'La fecha no puede ser posterior a hoy.',
  bad_grade: 'Ese grado no existe en la escala de esa modalidad.',
  not_found: 'No se ha encontrado. Puede que ya no esté publicado.',
  no_profile: 'Tu perfil no está creado todavía. Cierra sesión y vuelve a entrar.',
  limit: 'Has llegado al máximo de eventos guardados. Quita alguno pasado de tu calendario.',
  recent_sign_in_required: 'Por seguridad, vuelve a iniciar sesión y borra la cuenta en los 5 minutos siguientes.',
  staff_account: 'Tu cuenta gestiona un rocódromo o la web. Pide antes que te quiten ese rol.',
  server: 'No se ha podido completar. Inténtalo de nuevo en un momento.',
};

export function textoError(codigo) {
  return ERRORES[codigo] ?? 'No se ha podido guardar. Inténtalo de nuevo.';
}

/** "12 dic 2026" from AAAA-MM-DD, the same on the server and in the browser. */
export function fechaCorta(dia) {
  if (!dia) return '';
  return new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${dia}T12:00:00Z`));
}

/** "dic" from AAAA-MM. */
export function mesCorto(mes) {
  return new Intl.DateTimeFormat('es-ES', { month: 'short', timeZone: 'UTC' })
    .format(new Date(`${mes}-15T12:00:00Z`)).replace('.', '');
}

/** Up to two initials for the avatar. */
export function iniciales(nombre) {
  return String(nombre ?? '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0] ?? '').join('') || '?';
}

/** Today in Spain as AAAA-MM-DD, for the date picker's default and limit. */
export function hoy() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
}
