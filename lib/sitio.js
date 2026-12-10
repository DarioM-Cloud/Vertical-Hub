// The site's own origin, for links inside files other apps open (calendar feeds). Cached routes
// cannot read it from the request, so it comes from the environment: Vercel sets
// VERCEL_PROJECT_PRODUCTION_URL (the production domain, without https://) at build and run time.
export function origenDelSitio() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return 'http://localhost:3000';
}
