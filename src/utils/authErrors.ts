// Maps Firebase Auth errors to readable, actionable messages. Never returns an empty string.
export interface AuthErrorInfo {
  code: string;
  message: string;
  /** True when a full-page redirect sign-in is a reasonable next attempt. */
  canRetryWithRedirect: boolean;
}

const MESSAGES: Record<string, string> = {
  'auth/popup-blocked':
    'Your browser blocked the Google sign-in window. Allow pop-ups for this site, or retry and we will use a full-page sign-in.',
  'auth/popup-closed-by-user': 'The Google sign-in window was closed before it finished. Try again.',
  'auth/cancelled-popup-request': 'Another sign-in was already in progress. Wait a moment and try again.',
  'auth/unauthorized-domain':
    'This website address is not authorized for Firebase sign-in. In Firebase Console, open Authentication > Settings > Authorized domains and add the host shown in your address bar.',
  'auth/operation-not-allowed':
    'Google sign-in is turned off for this Firebase project. Enable it in Firebase Console under Authentication > Sign-in method.',
  'auth/invalid-api-key':
    'The Firebase API key in this build is invalid. Rebuild the app with the correct firebase-applet-config.json.',
  'auth/network-request-failed':
    'Could not reach Google to sign you in. Check your connection and try again.',
  'auth/operation-not-supported-in-this-environment':
    'Pop-up sign-in is not supported in this browser. Retrying with a full-page sign-in.',
  'auth/web-storage-unsupported':
    'This browser blocks the storage Firebase needs to keep you signed in. Allow site data or use a different browser.',
  'auth/internal-error': 'Google sign-in hit an internal error. Try again in a moment.',
};

export function describeAuthError(err: unknown): AuthErrorInfo {
  const raw = err as { code?: unknown; message?: unknown } | null | undefined;
  const code = typeof raw?.code === 'string' && raw.code.startsWith('auth/') ? raw.code : 'auth/unknown';
  const canRetryWithRedirect =
    code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment';

  if (MESSAGES[code]) {
    return { code, message: MESSAGES[code], canRetryWithRedirect };
  }

  const detail = typeof raw?.message === 'string' && raw.message.trim() ? ` (${raw.message.trim()})` : '';
  return {
    code,
    message: `Google sign-in did not complete${detail}. Try again, or check the browser console for the Firebase error code.`,
    canRetryWithRedirect: false,
  };
}
