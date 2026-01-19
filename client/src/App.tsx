import type { ApiResponse } from '@common/types/ping'
import { useEffect, useState } from 'react'
import './App.css'

function App() {
  const [apiData, setApiData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchApi = async () => {
      try {
        const response = await fetch("/api/hello");
        if (!response.ok) {
          throw new Error(`Erro: ${response.status}`);
        }
        const data = await response.json();
        setApiData(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error");
      } finally {
        setLoading(false);
      }
    };

    fetchApi();
  }, []);

  return (
    <div className="app-container">
      <h1>Avataris</h1>
      
      <div className="api-section">
        <h2>API Status:</h2>
        {loading && <p>Carregando...</p>}
        {error && <p style={{ color: "red" }}>Erro: {error}</p>}
        {apiData && (
          <div className="api-data">
            <p><strong>Status:</strong> {apiData.status}</p>
            <p><strong>Mensagem:</strong> {apiData.message}</p>
            <p><strong>Timestamp:</strong> {apiData.timestamp}</p>
          </div>
        )}
      </div>
    </div>
  )
}

export default App
