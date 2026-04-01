import { useState, useEffect } from 'react';

/**
 * Custom hook to fetch and manage patient dashboard data.
 * Bypasses slow AI agents by calling the direct database-backed endpoint.
 */
export const useDashboardData = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('clinic_ai_token');
      if (!token) {
        setLoading(false);
        return;
      }

      const response = await fetch('http://localhost:5000/api/portal/dashboard', {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      if (!response.ok) {
        throw new Error(`Error: ${response.status}`);
      }
      
      const json = await response.json();
      setData(json);
      setError(null);
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
      setError(err.message || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  return {
    data,
    loading,
    error,
    refresh: fetchDashboard
  };
};

/**
 * Hook specifically for medications with extended details.
 */
export const useMedications = () => {
  const [medications, setMedications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchMeds = async () => {
      try {
        const token = localStorage.getItem('clinic_ai_token');
        if (!token) {
          setLoading(false);
          return;
        }

        const response = await fetch('http://localhost:5000/api/portal/dashboard', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (response.ok) {
          const json = await response.json();
          setMedications(json.medications || []);
        }
      } catch (err) {
        console.error('Error fetching medications:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchMeds();
  }, []);

  return { medications, loading };
};

/**
 * Hook specifically for structured health history / clinical notes.
 */
export const useHealthRecords = () => {
  const [data, setData] = useState({ records: [], ai_summary: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchEHR = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('clinic_ai_token');
      if (!token) {
        setLoading(false);
        return;
      }

      const response = await fetch('http://localhost:5000/api/portal/dashboard', {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      if (response.ok) {
        const json = await response.json();
        setData({
          records: json.appointments || [], // placeholder
          ai_summary: json.summary || ''
        });
      }
    } catch (err) {
      setError(err.message || 'Failed to load records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEHR();
  }, []);

  return { data, loading, error, refresh: fetchEHR };
};

/**
 * Hook for fetching and managing vital signs history and alerts.
 */
export const useVitals = () => {
  const [data, setData] = useState({ readings: [], alerts: null, summary: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchVitals = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('clinic_ai_token');
      if (!token) {
        setLoading(false);
        return;
      }

      const response = await fetch('http://localhost:5000/api/portal/vitals', {
        headers: { Authorization: `Bearer ${token}` }
      });
      
      if (!response.ok) {
        throw new Error(`Error: ${response.status}`);
      }
      
      const json = await response.json();
      setData(json);
      setError(null);
    } catch (err) {
      console.error('Error fetching vitals:', err);
      setError(err.message || 'Failed to load vitals');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVitals();
  }, []);

  return { data, loading, error, refresh: fetchVitals };
};

/**
 * Global utility to submit new vitals to the backend.
 */
export const submitVitals = async (vitalsData) => {
  const token = localStorage.getItem('clinic_ai_token');
  if (!token) throw new Error("No authentication token found");

  const response = await fetch('http://localhost:5000/api/portal/vitals', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(vitalsData)
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error || `Server returned ${response.status}`);
  }

  return await response.json();
};
