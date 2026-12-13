import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Icon } from './Icon';
import './api-key.css';

type Action = 'show' | 'copy' | 'confirm' | 'rotate';
type KeyData = { key: string; version: string };

export function ApiKey() {
  const { user, apiFetch } = useAuth();
  const [revealed, setRevealed] = useState('');
  const [busy, setBusy] = useState<Action | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const version = useRef('');
  const active = useRef<AbortController | null>(null);
  const rotate = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function hide() {
      if (!document.hidden) return;
      setRevealed('');
      if (busy !== 'rotate') active.current?.abort();
    }
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [busy]);

  useEffect(() => () => active.current?.abort(), []);

  useEffect(() => {
    if (confirming) cancel.current?.focus();
  }, [confirming]);

  function closeConfirmation() {
    setConfirming(false);
    requestAnimationFrame(() => rotate.current?.focus());
  }

  async function run(action: Action) {
    if (active.current || !user) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(action);
    setError('');
    setNotice('');
    const rotating = action === 'rotate';
    try {
      if (action === 'confirm') setRevealed('');
      if (action === 'confirm' && version.current) {
        setConfirming(true);
        return;
      }

      const response = await apiFetch(
        rotating ? '/api/auth/api-key/rotate' : '/api/auth/api-key',
        {
          method: rotating ? 'POST' : 'GET',
          headers: {
            'X-Account-ID': user.id,
            ...(rotating && { 'Content-Type': 'application/json' }),
          },
          body: rotating
            ? JSON.stringify({ version: version.current })
            : undefined,
          signal: controller.signal,
          cache: 'no-store',
        }
      );
      if (response.status === 409) {
        version.current = '';
        setRevealed('');
        closeConfirmation();
        setError(
          'The key changed in another tab. Show or copy the current key.'
        );
        return;
      }
      if (!response.ok) throw new Error();
      const { data }: { data: KeyData } = await response.json();
      if (controller.signal.aborted) return;
      version.current = data.version;

      if (rotating) {
        closeConfirmation();
        setNotice('Key rotated. Copy the new key to update your apps.');
      } else if (action === 'confirm') {
        setConfirming(true);
      } else if (action === 'show') {
        setRevealed(data.key);
      } else {
        if (revealed) setRevealed(data.key);
        try {
          await navigator.clipboard.writeText(data.key);
          setNotice('API key copied.');
        } catch {
          setError('Clipboard unavailable. Show the key and copy it manually.');
        }
      }
    } catch {
      if (rotating) {
        version.current = '';
        closeConfirmation();
        setError(
          'Rotation could not be verified. Check the current key before trying again.'
        );
      } else if (!controller.signal.aborted) {
        setError(
          'Could not load your API key. Refresh the page and try again.'
        );
      }
    } finally {
      active.current = null;
      setBusy(null);
    }
  }

  return (
    <section
      className="api-key"
      aria-labelledby="key-title"
      aria-busy={busy !== null}
    >
      <div className="key-heading">
        <h3 id="key-title">API key</h3>
        {!confirming && (
          <button
            className="textlink"
            ref={rotate}
            disabled={!!busy}
            onClick={() => run('confirm')}
          >
            <Icon name="refresh" /> Rotate key
          </button>
        )}
      </div>
      {confirming ? (
        <>
          <p id="key-warning">
            <strong>Replace your API key?</strong> The current key will stop
            working immediately. Apps using it will need the new key.
          </p>
          <div className="actions">
            <button
              ref={cancel}
              className="btn small"
              disabled={!!busy}
              onClick={closeConfirmation}
            >
              Cancel
            </button>
            <button
              className="btn small danger"
              disabled={!!busy}
              aria-describedby="key-warning"
              onClick={() => run('rotate')}
            >
              {busy === 'rotate' ? 'Rotating…' : 'Confirm rotation'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Keep this private. Anyone with your key can view, upload, publish
            and delete your avatars.
          </p>
          <div className="key-field" id="key-field">
            {revealed ? (
              <code id="key-text" className="key-value" tabIndex={0}>
                {revealed}
              </code>
            ) : (
              <span id="key-text" className="key-mask">
                <span aria-hidden="true">avk_••••••••••••</span>
                <span className="sr-only">API key hidden</span>
              </span>
            )}
            <button
              className="textlink"
              disabled={!!busy}
              aria-controls="key-text"
              aria-expanded={!!revealed}
              onClick={() => (revealed ? setRevealed('') : run('show'))}
            >
              {revealed ? 'Hide' : busy === 'show' ? 'Loading…' : 'Show'}
            </button>
          </div>
          <div className="key-usage">
            <code>Authorization: Bearer &lt;key&gt;</code>
            <button
              className="btn small solid"
              disabled={!!busy}
              onClick={() => run('copy')}
            >
              <Icon name="copy" /> {busy === 'copy' ? 'Copying…' : 'Copy key'}
            </button>
          </div>
        </>
      )}
      {notice && (
        <div className="success" role="status">
          {notice}
        </div>
      )}
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
    </section>
  );
}
