// Role checks on verified session claims (docs/design.md §5.2). Shared by proxy.js and server code.
export const isSuperadmin = (session) => session?.rol === 'superadmin';

export const isStaff = (session) => session?.rol === 'staff' && typeof session.rocodromoId === 'string';

// Which role each admin route needs. Paths not listed only need a session.
const ROUTE_ROLES = [
  { prefix: '/admin-roco', allowed: isStaff },
  { prefix: '/admin-roles', allowed: isSuperadmin },
  { prefix: '/admin-fotos', allowed: isSuperadmin },
  { prefix: '/admin', allowed: isSuperadmin },
  { prefix: '/seed', allowed: isSuperadmin },
];

/** True when the session may open the path. The longer, more specific prefixes come first. */
export function canOpen(pathname, session) {
  const rule = ROUTE_ROLES.find(
    ({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  return rule ? rule.allowed(session) : true;
}
