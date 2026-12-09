import { permanentRedirect } from 'next/navigation';

// The directory now lives on the home page.
export default function RocodromosPage() {
  permanentRedirect('/#directorio');
}
