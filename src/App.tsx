import { useEffect, useState } from 'react';
import { UpdateBanner } from './components/UpdateBanner';
import { isNative } from './lib/platform';
import { useStore } from './lib/store';
import { appVersion } from './lib/updates';
import { AskClaude } from './pages/AskClaude';
import { Budgets } from './pages/Budgets';
import { Business } from './pages/Business';
import { Goals } from './pages/Goals';
import { Import } from './pages/Import';
import { Insights } from './pages/Insights';
import { Overview } from './pages/Overview';
import { Recurring } from './pages/Recurring';
import { Settings } from './pages/Settings';
import { Transactions } from './pages/Transactions';

const ROUTES = [
  { id: 'overview', label: 'Overview', icon: '📊', el: Overview },
  { id: 'transactions', label: 'Transactions', icon: '🧾', el: Transactions },
  { id: 'budgets', label: 'Budgets', icon: '🎯', el: Budgets },
  { id: 'recurring', label: 'Recurring', icon: '🔁', el: Recurring },
  { id: 'insights', label: 'Insights', icon: '💡', el: Insights },
  { id: 'goals', label: 'Savings goals', icon: '🏦', el: Goals },
  { id: 'business', label: 'Enskild firma', icon: '🏢', el: Business },
  { id: 'ask', label: 'Ask Claude', icon: '✨', el: AskClaude },
  { id: 'import', label: 'Import', icon: '⬆️', el: Import },
  { id: 'settings', label: 'Settings', icon: '⚙️', el: Settings },
] as const;

function currentRoute() {
  const id = location.hash.replace(/^#\/?/, '').split('?')[0];
  return ROUTES.find((r) => r.id === id) ?? ROUTES[0];
}

export function App() {
  const { loaded, data } = useStore();
  const [route, setRoute] = useState(currentRoute);
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => { appVersion().then(setVersion).catch(() => setVersion(null)); }, []);
  useEffect(() => {
    const on = () => { setRoute(currentRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const uncategorized = data.transactions.filter((t) => t.categoryId === 'uncategorized').length;
  const Page = route.el;

  return (
    <div className="layout">
      <nav className="sidebar" aria-label="Main">
        <div className="brand">🥨 <div>Crispy Eco<small>private finances{version && <> · v{version}</>}</small></div></div>
        {ROUTES.map((r) => (
          <a key={r.id} href={`#/${r.id}`} className={`nav-item ${r.id === route.id ? 'active' : ''}`}>
            <span aria-hidden>{r.icon}</span>{r.label}
            {r.id === 'transactions' && uncategorized > 0 && <span className="badge" style={{ marginLeft: 'auto' }} title="Uncategorized">{uncategorized}</span>}
          </a>
        ))}
        <div className="privacy">🔒 Your data stays {isNative ? 'on this Mac' : 'in this browser'} unless you choose to share it. No accounts, no servers, no tracking.</div>
      </nav>
      <main className="main">
        <UpdateBanner />
        {loaded ? <Page key={route.id} /> : <div className="muted">Loading…</div>}
      </main>
    </div>
  );
}
