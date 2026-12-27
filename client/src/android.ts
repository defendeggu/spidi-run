/** The Android app shows the game under this address (android/…/MainActivity.java); it has no server. */
const APP_HOST = 'appassets.androidplatform.net';
export const isAndroidApp = (host = location.host) => host === APP_HOST;
