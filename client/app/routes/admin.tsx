import '../admin.css';
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import { Layout, Modal } from '../components/Layout';
import { Icon } from '../components/Icon';
import { useAuth } from '../contexts/AuthContext';
import type { User } from '../types';
import { formatBytes } from '../types/avatar';

export function meta() {
  return [{ title: 'Admin | Avatares' }];
}

interface Usage {
  avatars: number;
  bytes: number;
}
interface Account extends User, Usage {
  suspended_at: string | null;
  last_login: string | null;
  created_at: string;
  current_id: string | null;
}
interface Directory {
  totals: Usage & { accounts: number; suspended: number; matches: number };
  users: Account[];
  limit: number;
}

const actions = {
  unpublish: [
    'Unpublish avatar',
    'The public link will show a placeholder. The owner keeps the image and can publish it again.',
  ],
  signout: [
    'Sign out everywhere',
    'All sessions will end immediately. The owner can log back in.',
  ],
  suspend: [
    'Suspend account',
    'This signs the owner out, blocks login and hides the public avatar until the account is restored.',
  ],
  restore: [
    'Restore account',
    'The owner can log in again. Their selected avatar will be public again.',
  ],
};
type Action = keyof typeof actions;
const date = (value: string | null) =>
  value
    ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' })
    : 'Never';

export default function Admin() {
  const { user, loading, apiFetch } = useAuth();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [version, reload] = useState(0);
  const [data, setData] = useState<Directory>();
  const [selected, setSelected] = useState<Account>();
  const [action, setAction] = useState<Action>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(query.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);
  useEffect(() => {
    if (!user?.isAdmin) return;
    const controller = new AbortController();
    setError('');
    setData(undefined);
    async function load() {
      try {
        const res = await apiFetch(
          '/api/admin/users?' +
            new URLSearchParams({ q: search, page: String(page) }),
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error();
        const directory = await res.json();
        if (!controller.signal.aborted) setData(directory);
      } catch {
        if (!controller.signal.aborted)
          setError('Could not load accounts. Refresh to try again.');
      }
    }
    load();
    return () => controller.abort();
  }, [page, search, user, apiFetch, version]);

  function close() {
    if (!busy) {
      setSelected(undefined);
      setAction(undefined);
      setError('');
    }
  }
  async function submit() {
    if (!selected || !action || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch('/api/admin/users/' + selected.id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          avatarId: action === 'unpublish' ? selected.current_id : undefined,
        }),
      });
      if (!res.ok) {
        setError((await res.json()).message);
        return;
      }
      setSelected(undefined);
      setAction(undefined);
      setNotice('Account updated for ' + selected.username + '.');
      reload((n) => n + 1);
    } catch {
      setError('Request failed. Check your connection and refresh.');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);
  if (loading)
    return (
      <p role="status" className="center">
        Checking access…
      </p>
    );
  if (!user) return <Navigate to="/login?next=admin" replace />;
  if (!user.isAdmin) return <Navigate to="/dashboard" replace />;
  const total = data?.totals;
  const pages = data
    ? Math.max(1, Math.ceil(data.totals.matches / data.limit))
    : 1;
  return (
    <Layout>
      <div className="pagehead row">
        <h1>Administration</h1>
        <button
          className="icon"
          title="Refresh"
          aria-label="Refresh"
          onClick={() => {
            setNotice('');
            reload((n) => n + 1);
          }}
        >
          <Icon name="refresh" />
        </button>
      </div>
      <section className="stats" aria-label="Instance totals">
        {Object.entries({
          Accounts: total?.accounts,
          Suspended: total?.suspended,
          Avatars: total?.avatars,
          'Upload storage': total && formatBytes(total.bytes),
        }).map(([label, value]) => (
          <div className="panel" key={label}>
            {label}
            <strong>{value ?? '—'}</strong>
          </div>
        ))}
      </section>
      {notice && (
        <p role="status" className="success toast">
          {notice}
        </p>
      )}
      <section className="panel directory">
        <div className="row">
          <h2>Accounts</h2>
          <input
            type="search"
            maxLength={254}
            aria-label="Search accounts"
            placeholder="Search username or email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {error && !selected ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : !data ? (
          <p className="center" role="status">
            Loading accounts…
          </p>
        ) : (
          <>
            {!data.users.length && (
              <p className="center">No matching accounts.</p>
            )}
            {data.users.map((account) => (
              <article key={account.id} className="account">
                <div className="identity">
                  {account.current_id && !account.suspended_at ? (
                    <img
                      loading="lazy"
                      width="44"
                      height="44"
                      alt=""
                      src={'/avatar/' + account.email_hash + '?size=48'}
                    />
                  ) : (
                    <span>{account.username[0].toUpperCase()}</span>
                  )}
                  <div>
                    <b>{account.username}</b>
                    <p>{account.email}</p>
                  </div>
                </div>
                <span
                  className={'badge ' + (account.suspended_at ? 'bad' : '')}
                >
                  {account.isAdmin
                    ? 'Admin'
                    : account.suspended_at
                      ? 'Suspended'
                      : 'Active'}
                </span>
                <p>
                  {account.avatars}{' '}
                  {account.avatars === 1 ? 'avatar' : 'avatars'} ·{' '}
                  {formatBytes(account.bytes)}
                </p>
                <p>
                  Last login
                  <br />
                  {date(account.last_login)}
                </p>
                <button
                  className="btn small"
                  aria-label={'Manage ' + account.username}
                  onClick={() => {
                    setSelected(account);
                    setNotice('');
                  }}
                >
                  {account.isAdmin ? 'Details' : 'Manage'}
                </button>
              </article>
            ))}
            <div className="row pages">
              <span role="status">
                {data.totals.matches}{' '}
                {data.totals.matches === 1 ? 'result' : 'results'} · Page {page}{' '}
                of {pages}
              </span>
              <div className="actions">
                <button
                  className="btn small"
                  disabled={page <= 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                <button
                  className="btn small"
                  disabled={page >= pages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
      {selected && (
        <Modal title={selected.username} close={close}>
          <p>
            {selected.email}
            <br />
            Joined {date(selected.created_at)} · {formatBytes(selected.bytes)}
            <br />
            <small>{selected.id}</small>
          </p>
          {selected.current_id && !selected.suspended_at && (
            <img
              className="portrait"
              width="128"
              height="128"
              src={'/avatar/' + selected.email_hash + '?size=128'}
              alt="Public avatar"
            />
          )}
          {selected.isAdmin ? (
            <p>
              Admin accounts are protected. Access is managed on the server.
            </p>
          ) : action ? (
            <>
              <h2>{actions[action][0]}?</h2>
              <p>{actions[action][1]}</p>
              <div className="actions">
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => {
                    setAction(undefined);
                    setError('');
                  }}
                >
                  Back
                </button>
                <button
                  disabled={busy}
                  className={
                    'btn ' + (action === 'restore' ? 'primary' : 'danger')
                  }
                  onClick={submit}
                >
                  {busy ? 'Updating…' : 'Confirm'}
                </button>
              </div>
            </>
          ) : (
            <div className="stack">
              {selected.current_id && (
                <button className="btn" onClick={() => setAction('unpublish')}>
                  {actions.unpublish[0]}
                </button>
              )}
              {selected.suspended_at ? (
                <button
                  className="btn primary"
                  onClick={() => setAction('restore')}
                >
                  {actions.restore[0]}
                </button>
              ) : (
                <>
                  <button className="btn" onClick={() => setAction('signout')}>
                    {actions.signout[0]}
                  </button>
                  <button
                    className="btn danger"
                    onClick={() => setAction('suspend')}
                  >
                    {actions.suspend[0]}
                  </button>
                </>
              )}
            </div>
          )}
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
        </Modal>
      )}
    </Layout>
  );
}
