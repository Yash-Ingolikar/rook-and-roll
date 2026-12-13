/**
 * Firebase web settings for sign-in. These values are public by design (Firebase protects accounts
 * with the list of authorised domains, not by hiding this object), so they live in the code.
 *
 * Set to null to turn sign-in off: everyone then plays as a guest, and the server must have
 * FIREBASE_PROJECT_ID empty too (wrangler.jsonc).
 */
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

/** Firebase project "rook-and-roll". Sign-in methods on: Google (Anonymous is on too but not used). */
export const FIREBASE_CONFIG: FirebaseWebConfig | null = {
  apiKey: 'AIzaSyA4N03_Z22FLwUCZHibFYFbBxtfd9pHsVQ',
  authDomain: 'rook-and-roll.firebaseapp.com',
  projectId: 'rook-and-roll',
  appId: '1:1031362738026:web:670743da75a1000fe41713',
};
