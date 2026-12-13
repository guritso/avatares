import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { useAuth } from '../contexts/AuthContext';
import { Layout } from './Layout';
import { keepForGoogle, useDraft } from '../studio/Draft';
import '../account.css';
import { Icon } from './Icon';

export function AccountForm({ signup = false }: { signup?: boolean }) {
  const { options, user, loading, register, login, loginWithGoogle } =
    useAuth();
  const { draft, setDraft } = useDraft();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(
    params.get('error') === 'suspended'
      ? 'Account suspended. Contact the administrator.'
      : params.get('error') === 'closed'
        ? 'Registration is closed. Contact the administrator.'
        : params.get('error') === 'google'
          ? 'Google sign-in failed. Try again with a verified account.'
          : ''
  );
  const checks = [
    ['8–64 characters', password.length >= 8 && password.length <= 64],
    ['Uppercase', /[A-Z]/.test(password)],
    ['Lowercase', /[a-z]/.test(password)],
    ['Number', /\d/.test(password)],
  ] as const;
  const destination = params.get('next') === 'admin' ? '/admin' : '/dashboard';
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const username = String(data.get('username')).trim();
    const secret = String(data.get('password'));
    if (signup && secret !== data.get('confirmPassword')) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    if (signup) {
      const result = await register(
        username,
        String(data.get('email')).trim(),
        secret
      );
      if (result.error) {
        setError(result.error);
        setBusy(false);
        return;
      }
    }
    const result = await login(username, secret);
    if (result.error) {
      if (signup) navigate('/login?registered=true');
      else setError(result.error);
      setBusy(false);
    }
  }
  if (user) return <Navigate to={destination} replace />;
  return (
    <Layout>
      <section className="auth">
        <aside className="auth-art">
          {draft ? (
            <img
              width={draft.size}
              height={draft.size}
              src={draft.image}
              alt="Your pending avatar"
            />
          ) : (
            <div
              role="img"
              aria-label={
                signup
                  ? 'Full moon on a sky blue print'
                  : 'Black cat on a lime print'
              }
              className={'print print-' + (signup ? '3' : '1')}
            />
          )}
          <div className="row label">
            {draft ? 'Your print' : signup ? '04 / Orbit' : '02 / Nine lives'}
            <span>
              {draft?.size || 512} × {draft?.size || 512}
            </span>
          </div>
        </aside>
        <div className="auth-fields stack">
          {signup && options?.registration === false ? (
            <>
              <h1>Registration closed</h1>
              <p>Contact the administrator to request an account.</p>
              <Link to="/login" className="btn primary">
                Log in
              </Link>
            </>
          ) : (
            <>
              <h1>{signup ? 'Create account' : 'Log in'}</h1>
              <p>
                {draft
                  ? 'Your print is ready. Sign in to review it before saving.'
                  : signup
                    ? 'Start your avatar library.'
                    : 'Manage your library and public avatar.'}
              </p>
              {draft && (
                <div className="row draft-note">
                  <img
                    width="48"
                    height="48"
                    src={draft.image}
                    alt="Your print"
                  />
                  <button className="textlink" onClick={() => setDraft(null)}>
                    Discard print
                  </button>
                </div>
              )}
              {params.has('registered') && (
                <p className="success">Account created. Log in to continue.</p>
              )}
              <form className="stack" onSubmit={submit}>
                <label>
                  Username
                  <input
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    name="username"
                    minLength={signup ? 3 : 1}
                    maxLength={signup ? 20 : undefined}
                    pattern={signup ? '[a-zA-Z0-9_]+' : undefined}
                    title={
                      signup ? 'Use letters, numbers or underscores' : undefined
                    }
                    placeholder="Your username"
                  />
                  {signup && (
                    <small>3–20 letters, numbers or underscores</small>
                  )}
                </label>
                {signup && (
                  <label>
                    Email
                    <input
                      required
                      name="email"
                      type="email"
                      maxLength={254}
                      autoComplete="email"
                      placeholder="you@example.com"
                    />
                  </label>
                )}
                <label>
                  Password
                  <span className="secret">
                    <input
                      type={visible ? 'text' : 'password'}
                      required
                      minLength={signup ? 8 : undefined}
                      maxLength={signup ? 64 : 256}
                      name="password"
                      autoComplete={
                        signup ? 'new-password' : 'current-password'
                      }
                      placeholder={
                        signup ? 'Create a password' : 'Your password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      aria-pressed={visible}
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? 'Hide' : 'Show'}
                    </button>
                  </span>
                </label>
                {signup && (
                  <>
                    <div className="checks">
                      {checks.map(([label, pass]) => (
                        <small key={label} className={pass ? 'pass' : ''}>
                          {pass ? '✓ ' : '○ '}
                          {label}
                        </small>
                      ))}
                    </div>
                    <label>
                      Confirm password
                      <input
                        required
                        type={visible ? 'text' : 'password'}
                        name="confirmPassword"
                        autoComplete="new-password"
                        placeholder="Repeat your password"
                      />
                    </label>
                  </>
                )}
                {error && (
                  <p role="alert" className="alert">
                    {error}
                  </p>
                )}
                <button
                  disabled={
                    busy || loading || (signup && !checks.every((c) => c[1]))
                  }
                  className="btn primary"
                >
                  {busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}
                  <Icon name="arrow" />
                </button>
              </form>
              {options?.google && (
                <button
                  className="btn"
                  onClick={() => {
                    try {
                      keepForGoogle(draft);
                      loginWithGoogle();
                    } catch {
                      setError(
                        'Enable browser storage to keep your print during Google sign-in, or log in with your password.'
                      );
                    }
                  }}
                >
                  Continue with Google
                </button>
              )}
              {signup ? (
                <p>
                  Already registered?{' '}
                  <Link className="textlink" to="/login">
                    Log in
                  </Link>
                </p>
              ) : (
                options?.registration && (
                  <p>
                    New here?{' '}
                    <Link className="textlink" to="/register">
                      Create account
                    </Link>
                  </p>
                )
              )}
            </>
          )}
        </div>
      </section>
    </Layout>
  );
}
