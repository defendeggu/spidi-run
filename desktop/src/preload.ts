import { contextBridge, ipcRenderer } from 'electron';

/**
 * The only bridge between the app and the game: the update from the credits. The page can only ask for it;
 * what is installed is decided by the app. Nothing else of Node or Electron is exposed.
 */
contextBridge.exposeInMainWorld('spidiDesktop', {
  update: async (onProgress: (share: number) => void) => {
    const listen = (_e: unknown, share: number) => onProgress(share);
    ipcRenderer.on('spidi:update-progress', listen);
    try {
      return (await ipcRenderer.invoke('spidi:update')) as string | null;
    } finally {
      ipcRenderer.off('spidi:update-progress', listen);
    }
  },
});
