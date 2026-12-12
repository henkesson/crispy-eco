/** In-app updates for the Mac app (Tauri updater). No-ops in the browser. */
import { isNative } from './platform';

export interface AvailableUpdate {
  version: string;
  notes?: string;
  install: (onProgress: (pct: number | null) => void) => Promise<void>;
}

export async function appVersion(): Promise<string | null> {
  if (!isNative) return null;
  const { getVersion } = await import('@tauri-apps/api/app');
  return getVersion();
}

/** Returns the newer version if there is one, null if up to date. Throws if the check fails. */
export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  if (!isNative) return null;
  const { check } = await import('@tauri-apps/plugin-updater');
  const update = await check();
  if (!update) return null;
  return {
    version: update.version,
    notes: update.body,
    install: async (onProgress) => {
      let total = 0;
      let done = 0;
      await update.downloadAndInstall((e) => {
        if (e.event === 'Started') total = e.data.contentLength ?? 0;
        if (e.event === 'Progress') { done += e.data.chunkLength; onProgress(total ? Math.round((done / total) * 100) : null); }
      });
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    },
  };
}
