import { useEffect, useState } from 'react';
import { isNative } from '../lib/platform';
import { checkForUpdate, type AvailableUpdate } from '../lib/updates';

const SIX_HOURS = 6 * 60 * 60 * 1000;

/** Shows "new version available" at the top of the app (Mac app only). */
export function UpdateBanner() {
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  const [dismissed, setDismissed] = useState('');
  const [progress, setProgress] = useState<number | null | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isNative) return;
    const run = () => checkForUpdate().then(setUpdate).catch((e) => console.warn('Update check failed', e));
    const first = setTimeout(run, 3000);
    const every = setInterval(run, SIX_HOURS);
    return () => { clearTimeout(first); clearInterval(every); };
  }, []);

  if (!update || dismissed === update.version) return null;
  const installing = progress !== undefined;

  return (
    <div className="update-banner" role="status">
      <div>
        <b>Crispy Eco {update.version} is available.</b>
        {update.notes && (
          <details className="small">
            <summary>What's new</summary>
            <div style={{ whiteSpace: 'pre-wrap', marginTop: 4 }}>{update.notes}</div>
          </details>
        )}
        {error && <div className="small" style={{ color: 'var(--critical)' }}>Update failed: {error}</div>}
      </div>
      <span className="spacer" />
      {installing ? (
        <span className="small">{progress === null ? 'Downloading…' : progress < 100 ? `Downloading… ${progress}%` : 'Installing…'}</span>
      ) : (
        <>
          <button className="btn small" onClick={() => setDismissed(update.version)}>Later</button>
          <button className="btn primary small" onClick={() => {
            setError('');
            setProgress(null);
            update.install(setProgress).catch((e) => { setError(String(e)); setProgress(undefined); });
          }}>Install and restart</button>
        </>
      )}
    </div>
  );
}
