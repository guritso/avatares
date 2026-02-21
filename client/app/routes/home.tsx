import type { Route } from './+types/home';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../contexts/AuthContext';
import { Logo, LogoMark } from '../components/Logo';

export function meta({}: Route.MetaArgs) {
  return [
    { title: 'Avatares' },
    { name: 'description', content: 'Self-hosted avatar management' },
  ];
}

export default function Home() {
  const { user, logout, loading } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-200 flex flex-col overflow-x-hidden">
      <header className="border-b border-neutral-800">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3">
            <Logo className="w-5 h-5 text-emerald-500" />
            <span className="text-lg tracking-tight font-medium text-neutral-100">
              AVATARES
            </span>
          </Link>
          <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end">
            {!loading && (
              <>
                {user ? (
                  <>
                    <Link
                      to="/dashboard"
                      className="text-sm text-neutral-400 hover:text-neutral-200 transition-colors"
                    >
                      {user.username}
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="text-xs uppercase tracking-wider text-neutral-500 hover:text-neutral-300 transition-colors"
                    >
                      Logout
                    </button>
                  </>
                ) : (
                  <Link
                    to="/login"
                    className="text-xs uppercase tracking-wider px-4 py-2 bg-neutral-100 text-neutral-950 hover:bg-neutral-300 transition-colors"
                  >
                    Login
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-16">
        <div className="max-w-md w-full text-center">
          <div className="inline-flex items-center justify-center mb-8">
            <LogoMark className="w-16 h-16 text-emerald-500" />
          </div>

          <h1 className="text-3xl font-medium text-neutral-100 mb-4">
            Avatar hosting.
            <br />
            <span className="text-neutral-500">Self-hosted.</span>
          </h1>

          <p className="text-neutral-400 mb-8 leading-relaxed">
            Simple avatar upload and management for your applications. Run it
            yourself. No external dependencies.
          </p>

          <div className="flex justify-center gap-3 mb-12">
            {user ? (
              <Link
                to="/dashboard"
                className="px-6 py-3 bg-emerald-500 text-neutral-950 text-sm font-medium uppercase tracking-wider hover:bg-emerald-400 transition-colors"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="px-6 py-3 bg-emerald-500 text-neutral-950 text-sm font-medium uppercase tracking-wider hover:bg-emerald-400 transition-colors"
                >
                  Get Started
                </Link>
                <a
                  href="https://github.com/guritso/avatares"
                  target="_blank"
                  rel="noreferrer"
                  className="px-6 py-3 border border-neutral-700 text-neutral-400 text-sm font-medium uppercase tracking-wider hover:border-neutral-500 hover:text-neutral-200 transition-colors flex items-center gap-2"
                >
                  <svg
                    className="w-4 h-4"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
                  </svg>
                  Source
                </a>
              </>
            )}
          </div>

          <div className="grid grid-cols-3 gap-px bg-neutral-800 border border-neutral-800">
            {[
              { label: 'Upload', desc: 'Drag & drop' },
              { label: 'API', desc: 'Simple REST' },
              { label: 'Self-Host', desc: 'Your data' },
            ].map((item) => (
              <div key={item.label} className="bg-neutral-950 p-4">
                <p className="text-xs uppercase tracking-wider text-emerald-500 mb-1">
                  {item.label}
                </p>
                <p className="text-sm text-neutral-400">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </main>

      <footer className="border-t border-neutral-800">
        <div className="max-w-5xl mx-auto px-4 py-6 flex items-center justify-between">
          <p className="text-xs text-neutral-600">Open source. Self host.</p>
          <a
            href="https://github.com/guritso/avatares"
            target="_blank"
            rel="noreferrer"
            className="text-xs text-neutral-500 hover:text-neutral-300 transition-colors"
          >
            GitHub →
          </a>
        </div>
      </footer>
    </div>
  );
}
