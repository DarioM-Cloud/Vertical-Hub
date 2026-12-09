import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const nextConfig = {
  // No static export: session cookies, proxy.js and server actions need a server (docs/design.md §3).
  // The Admin SDK is loaded by Node as is: bundled by Turbopack, Firestore fails to resolve
  // its @opentelemetry/api dependency at run time.
  serverExternalPackages: ['firebase-admin', '@google-cloud/firestore'],
  images: {
    // Keeps image optimisation off, so the Vercel Hobby image quota cannot run out.
    unoptimized: true,
  },
  sassOptions: {
    includePaths: [path.join(__dirname)],
    prependData: `@use "@/app/styles/breakpoints.scss" as *;`,
    silenceDeprecations: ['legacy-js-api', 'import']
  },
};

export default nextConfig;