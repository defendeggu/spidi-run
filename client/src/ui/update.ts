import { isAndroidApp } from '../android';
import { desktopUpdate } from '../desktop';
import { mountUpdate } from '../kit/updateBox';
import { releaseRules } from '../kit/updateRules';

/** Update button of the credits. It is the same in all Spidi games and comes from the Spidi Kit. */
export function bindUpdate(box: HTMLElement) {
  mountUpdate(box, {
    rules: releaseRules('spidi-run', 'Spidi-Run'),
    version: __APP_VERSION__,
    install: desktopUpdate(),
    android: isAndroidApp() ? __APP_VERSION__ : null,
    bundled: isAndroidApp(),
    helper: 'spidi-run-update',
  });
}
