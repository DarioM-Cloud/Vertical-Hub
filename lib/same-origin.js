// Cross-site request forgery check for route handlers (docs/design.md §5.1).
// Server actions get the same check from Next.js itself.
export function isSameOrigin(request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !host) return false;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
