/**
 * Differences between running in a browser (npm run dev) and as the native Mac app (Tauri).
 * Everything else in the app is identical.
 */
import { get, set } from 'idb-keyval';

export const isNative = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

const IDB_KEY = 'crispy-eco:data:v1';

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

/** Load the saved app data (parsed), or undefined on first run. */
export async function loadData(): Promise<unknown> {
  if (isNative) {
    const s = await invoke<string | null>('load_data');
    return s ? JSON.parse(s) : undefined;
  }
  return get(IDB_KEY);
}

let pending: unknown = undefined;
let saving = false;

/** Save the app data. Calls made while a save is running are coalesced into one follow-up save. */
export async function saveData(data: unknown): Promise<void> {
  pending = data;
  if (saving) return;
  saving = true;
  try {
    while (pending !== undefined) {
      const d = pending;
      pending = undefined;
      if (isNative) await invoke('save_data', { json: JSON.stringify(d), today: new Date().toISOString().slice(0, 10) });
      else await set(IDB_KEY, d);
    }
  } finally {
    saving = false;
  }
}

/** Offer a text file to the user: a download in the browser, a Save dialog in the app. */
export async function saveTextFile(fileName: string, contents: string, kind: 'csv' | 'json'): Promise<boolean> {
  if (isNative) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const path = await save({
      defaultPath: fileName,
      filters: [kind === 'csv' ? { name: 'CSV', extensions: ['csv'] } : { name: 'JSON', extensions: ['json'] }],
    });
    if (!path) return false;
    await invoke('write_export', { path, contents });
    return true;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contents], { type: kind === 'csv' ? 'text/csv' : 'application/json' }));
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return true;
}

/** Open a web page in the user's default browser. */
export async function openExternal(url: string): Promise<void> {
  if (isNative) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
  } else {
    window.open(url, '_blank');
  }
}

export async function copyText(text: string): Promise<void> {
  if (isNative) {
    const { writeText } = await import('@tauri-apps/plugin-clipboard-manager');
    await writeText(text);
  } else {
    await navigator.clipboard.writeText(text);
  }
}

/** Native only: the folder holding data.json, and a way to show it in Finder. */
export async function dataFolder(): Promise<string | null> {
  return isNative ? invoke<string>('data_folder') : null;
}
export async function showDataFolder(): Promise<void> {
  const dir = await dataFolder();
  if (!dir) return;
  const { openPath } = await import('@tauri-apps/plugin-opener');
  await openPath(dir);
}
