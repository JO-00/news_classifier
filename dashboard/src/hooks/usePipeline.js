import { useState, useEffect } from 'react';

export function usePipeline() {
  const [data, setData] = useState({
    tracks: { bm25: [], hdbscan: [], aggregate: [] },
    stabilityCurves: [],
    totalArticles: 0,
    totalChunks: 0
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

useEffect(() => {
  const loadInitialPipelineData = async () => {
    try {
      // Fetching default track (bm25) and stability curves from the API
      const [bm25Res, stabilityRes] = await Promise.all([
        fetch('http://localhost:8000/api/v1/pipeline/tracks/bm25'),
        fetch('http://localhost:8000/api/v1/pipeline/metrics/stability')
      ]);

      if (!bm25Res.ok || !stabilityRes.ok) {
        throw new Error('Failed to synchronize with Python ML Engine.');
      }

      const bm25Clusters = await bm25Res.json();
      const stabilityCurves = await stabilityRes.json();

      setData({
        tracks: {
          bm25: bm25Clusters,
          hdbscan: [], // Will load on-demand when user switches tabs
          aggregate: []
        },
        stabilityCurves: stabilityCurves,
        totalArticles: 0, // Calculated dynamically if needed
        totalChunks: 0
      });
      setLoading(false);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  loadInitialPipelineData();
}, []);

  return { ...data, loading, error };
}