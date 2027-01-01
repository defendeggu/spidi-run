/** Set by the Windows app (desktop/src/preload.ts), missing in the browser. */
interface DesktopBridge {
  /** loads and starts the installer of the newest version; resolves to an error text or null (the app closes itself) */
  update(onProgress: (share: number) => void): Promise<string | null>;
}

/** Windows app: installs the newest version; null in the browser. */
export const desktopUpdate = () => (window as { spidiDesktop?: DesktopBridge }).spidiDesktop?.update ?? null;
