import { SocialLogin } from '@capgo/capacitor-social-login';

const GOOGLE_WEB_CLIENT_ID = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID ?? '';

let initialized = false;

export function isGoogleAuthConfigured(): boolean {
  return Boolean(GOOGLE_WEB_CLIENT_ID);
}

export async function signOutGoogleNative(): Promise<void> {
  try {
    await SocialLogin.logout({ provider: 'google' });
  } catch {
    // Ignore if already signed out or on web
  }
}

export async function signInWithGoogleNative(): Promise<string> {
  if (!GOOGLE_WEB_CLIENT_ID) {
    throw new Error('Google Web Client ID is not configured in this build.');
  }
  if (!initialized) {
    await SocialLogin.initialize({
      google: {
        webClientId: GOOGLE_WEB_CLIENT_ID,
        mode: 'online',
        skipAuthOnlyAuthorizationAfterSignIn: true,
      },
    });
    initialized = true;
  }
  const response = await SocialLogin.login({
    provider: 'google',
    options: {
      scopes: ['email', 'profile'],
    },
  });
  const result = response.result as { idToken?: string | null; responseType?: string };
  if (!result?.idToken) {
    throw new Error('Google did not return an ID token. Check that your Android and Web OAuth clients are in the same Google Cloud project.');
  }
  return result.idToken;
}
