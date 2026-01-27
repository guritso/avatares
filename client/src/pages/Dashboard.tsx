import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

type RootResponse = {
  status: string;
  service: string;
  timestamp: string;
};

export default function Dashboard() {
  const { user, logout } = useAuth(); // Usando o logout do contexto
  const [apiData, setApiData] = useState<RootResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchApi = async () => {
      try {
        const response = await fetch('/api');
        if (!response.ok) {
          throw new Error(`Error: ${response.status}`);
        }
        const data = await response.json();
        setApiData(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Error');
      } finally {
        setLoading(false);
      }
    };

    fetchApi();
  }, []);

  return (
    <div style={{ width: '100%' }}>
      <nav
        style={{
          marginBottom: '3rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '1px solid var(--dark-card)',
          paddingBottom: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <h2 style={{ margin: 0, color: 'var(--dark-accent)' }}>
            Avataris Dashboard
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <span style={{ fontSize: '0.9rem', color: 'var(--dark-highlight)' }}>
            Olá, {user?.username}
          </span>
          <button
            onClick={logout}
            style={{
              fontSize: '0.8rem',
              padding: '0.4rem 0.8rem',
              backgroundColor: 'transparent',
              border: '1px solid var(--dark-text)',
              color: 'var(--dark-text)',
            }}
          >
            Sair
          </button>
        </div>
      </nav>

      <div
        style={{
          display: 'grid',
          gap: '2rem',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
        }}
      >
        <div className="card">
          <h3 style={{ color: 'var(--dark-highlight)', marginTop: 0 }}>
            Bem-vindo
          </h3>
          <p>Este é o seu painel de controle principal.</p>
          <p>ID do Usuário: {user?.id}</p>
        </div>

        <div className="api-section" style={{ marginTop: 0 }}>
          <h4 style={{ marginTop: 0 }}>Status do Sistema</h4>

          {loading && <p>Verificando conexão...</p>}
          {error && (
            <p style={{ color: '#ff6b6b' }}>Erro ao conectar: {error}</p>
          )}

          {apiData && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
              }}
            >
              <div
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              >
                <span
                  style={{
                    width: '10px',
                    height: '10px',
                    borderRadius: '50%',
                    backgroundColor: 'var(--dark-accent)',
                    display: 'inline-block',
                  }}
                ></span>
                <strong>Serviço:</strong> {apiData.service}
              </div>
              <div style={{ fontSize: '0.8em', opacity: 0.8 }}>
                Ping: {new Date(apiData.timestamp).toLocaleTimeString()}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
