import type { RootResponse } from '@common/types/api';
import { useEffect, useState } from 'react';
import './App.css';

function App() {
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
    <div className="app-container">
      <h1>Avataris</h1>

      <div className="api-section">
        <h2>API Status:</h2>
        {loading && <p>loading..</p>}
        {error && <p style={{ color: 'red' }}>Error: {error}</p>}
        {apiData && (
          <div className="api-data">
            <p>
              <strong>Status:</strong> {apiData.status}
            </p>
            <p>
              <strong>Service:</strong> {apiData.service}
            </p>
            <p>
              <strong>Timestamp:</strong> {apiData.timestamp}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
