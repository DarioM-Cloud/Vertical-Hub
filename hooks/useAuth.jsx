// Kept so existing imports keep working. Each call used to open its own Firestore listener
// (and leaked it); now every component reads the single provider in context/AuthContext.
export { useAuth } from '@/context/AuthContext';
