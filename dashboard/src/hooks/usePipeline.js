import { useState, useEffect, useCallback } from 'react';

export function usePipeline() {
  const [data, setData] = useState({
    tracks: { bm25: [], hdbscan: [], aggregate: [] },
    stabilityCurves: [],
    entities: [],
    totalArticles: 0,
    totalChunks: 0
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [bm25Res, hdbscanRes, aggRes, entitiesRes] = await Promise.all([
        fetch('http://localhost:8000/api/v1/pipeline/tracks/bm25'),
        fetch('http://localhost:8000/api/v1/pipeline/tracks/hdbscan'),
        fetch('http://localhost:8000/api/v1/pipeline/tracks/aggregate'),
        fetch('http://localhost:8000/api/v1/visualization/get_entities')
      ]);

      const bm25Clusters = await bm25Res.json();
      const hdbscanClusters = await hdbscanRes.json();
      const aggClusters = await aggRes.json();
      const entities = await entitiesRes.json();

      const entitiesList = entities.value || entities || [];

      setData({
        tracks: {
          bm25: bm25Clusters.value || [],
          hdbscan: hdbscanClusters.value || [],
          aggregate: aggClusters.value || []
        },
        stabilityCurves: [], // Will be fetched per entity
        entities: entitiesList,
        totalArticles: 0,
        totalChunks: 0
      });
      setLoading(false);
    } catch (err) {
      console.error('Pipeline loading error:', err);
      setError(err.message);
      setLoading(false);
    }
  }, []);

  // ✅ NEW: Fetch stability curves for a specific entity
  const fetchStabilityCurves = useCallback(async (entityName) => {
    if (!entityName) return [];
    
    try {
      const response = await fetch(
        `http://localhost:8000/api/v1/pipeline/metrics/stability?entity=${entityName}`
      );
      
      if (!response.ok) {
        throw new Error('Failed to fetch stability curves');
      }
      
      const data = await response.json();
      return data || [];
    } catch (err) {
      console.error('Failed to fetch stability curves:', err);
      return [];
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { 
    ...data, 
    loading, 
    error, 
    refetchEntities: fetchData,
    fetchStabilityCurves // ✅ Export the new function
  };
}