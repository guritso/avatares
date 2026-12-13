import { Link, NavLink } from 'react-router';
import { useState, useRef, useEffect, type ReactNode } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Logo } from './Logo';
import { Icon } from './Icon';
import { ApiKey } from './ApiKey';
import { useDraft } from '../studio/Draft';

export const github = 'https://github.com/guritso/avatares';
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="modal"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <div className="row">
        <h2>{title}</h2>
        <button aria-label="Close" className="icon" onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout, loading, options } = useAuth();
  const { setDraft } = useDraft();
  const [account, setAccount] = useState(false);
  const [help, setHelp] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className="site">
      <a href="#main" className="skip">
        Skip to content
      </a>
      <header>
        <div className="wrap row">
          <div className="mast">
            <Logo />
            <span className="brand-caption">
              Self-hosted
              <br />
              avatar service
            </span>
          </div>
          <nav aria-label="Main">
            {user ? (
              <>
                <NavLink end to="/" className="help">
                  Photo booth
                </NavLink>
                <NavLink to="/dashboard">My avatars</NavLink>
                {user.isAdmin && (
                  <NavLink to="/admin">
                    <Icon name="shield" /> Admin
                  </NavLink>
                )}
                <button
                  className="username"
                  onClick={() => setAccount(true)}
                  title="Account details and API key"
                  aria-label={`Account details for ${user.username}`}
                  aria-haspopup="dialog"
                >
                  <Icon name="account" />
                  <span>{user.username}</span>
                </button>
                <button
                  title="Log out"
                  aria-label="Log out"
                  className="icon"
                  onClick={() =>
                    logout()
                      .then(() => setDraft(null))
                      .catch((e) => setError(e.message))
                  }
                >
                  <Icon name="logout" />
                </button>
              </>
            ) : (
              <>
                <button className="help" onClick={() => setHelp(true)}>
                  How it works
                </button>
                {!loading && (
                  <>
                    <Link
                      to="/login"
                      className={options?.registration ? '' : 'btn solid small'}
                    >
                      Log in
                    </Link>
                    {options?.registration && (
                      <Link to="/register" className="btn solid small">
                        Create account <Icon name="arrow" />
                      </Link>
                    )}
                  </>
                )}
              </>
            )}
          </nav>
        </div>
      </header>
      {error && (
        <div className="alert wrap" role="alert">
          {error}
        </div>
      )}
      <main id="main" className="wrap">
        {children}
      </main>
      <footer>
        <div className="wrap row">
          <span className="imprint">
            <i aria-hidden="true" />
            Avatares / Apache 2.0
          </span>
          <nav aria-label="More">
            {user && (
              <button aria-haspopup="dialog" onClick={() => setAccount(true)}>
                Account
              </button>
            )}
            <button onClick={() => setHelp(true)}>How it works</button>
            <a href={github} target="_blank" rel="noreferrer">
              GitHub <Icon name="external" />
            </a>
          </nav>
        </div>
      </footer>
      {account && user && (
        <Modal title="Account details" close={() => setAccount(false)}>
          <p>
            <b>{user.username}</b> · {user.isAdmin ? 'Administrator' : 'Member'}
            <br />
            {user.email}
          </p>
          <label>
            Account ID
            <input
              className="snippet"
              readOnly
              value={user.id}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <ApiKey key={user.id} />
        </Modal>
      )}
      {help && (
        <Modal title="How it works" close={() => setHelp(false)}>
          <ol className="steps">
            <li>
              <b>Make a print</b>
              <p>
                Choose a print or open your own JPG, PNG or WebP. Zoom in and
                drag to reframe. Download a PNG without sending your photo to
                the server.
              </p>
            </li>
            <li>
              <b>Host your avatar</b>
              <p>
                Save a print to your library or upload a JPG, PNG or animated
                GIF up to 5 MB in My avatars. Your first upload becomes public.
              </p>
            </li>
            <li>
              <b>Copy your public link</b>
              <p>
                Choose a size from 16 to 512 pixels. Paste the URL into an app
                that accepts image links, or copy the HTML or Markdown for your
                site.
              </p>
            </li>
            <li>
              <b>Switch anytime</b>
              <p>
                Select “Set active” in your library to update the same link.
                Your other uploads stay private.
              </p>
            </li>
          </ol>
          <a
            className="textlink"
            href={github + '#local-development'}
            target="_blank"
            rel="noreferrer"
          >
            Self-hosting guide <Icon name="external" />
          </a>
        </Modal>
      )}
    </div>
  );
}
