import type { JSX } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function RequireAuth({ children }: { children: JSX.Element }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  // Enquanto estiver verificando a sessão, mostramos nada ou um spinner simples
  // Isso impede que o redirecionamento aconteça antes da hora
  if (isLoading) {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          height: '100vh',
          color: 'var(--dark-text)',
        }}
      >
        Carregando...
      </div>
    );
  }

  if (!isAuthenticated) {
    // Redireciona para login, mas salva de onde eles vieram
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
