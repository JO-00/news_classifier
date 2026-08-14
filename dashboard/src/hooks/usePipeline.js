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
    console.log('🔄 fetchData CALLED');
    setLoading(true);
    try {
      const [bm25Res, hdbscanRes, aggRes, entitiesRes] = await Promise.all([
        fetch('http://localhost:8000/api/v1/pipeline/tracks/bm25'),
        fetch('http://localhost:8000/api/v1/pipeline/tracks/hdbscan'),
        fetch('http://localhost:8000/api/v1/pipeline/tracks/aggregate'),
        fetch('http://localhost:8000/api/v1/visualization/get_entities')
      ]);

      console.log('📡 API Responses status:', {
        bm25: bm25Res.status,
        hdbscan: hdbscanRes.status,
        aggregate: aggRes.status,
        entities: entitiesRes.status
      });

      const bm25Clusters = await bm25Res.json();
      const hdbscanClusters = await hdbscanRes.json();
      const aggClusters = await aggRes.json();
      const entities = await entitiesRes.json();

      console.log('📦 RAW API DATA:', {
        bm25Clusters: bm25Clusters,
        bm25Length: bm25Clusters?.length,
        bm25IsArray: Array.isArray(bm25Clusters),
        hdbscanClusters: hdbscanClusters,
        hdbscanLength: hdbscanClusters?.length,
        aggClusters: aggClusters,
        aggLength: aggClusters?.length
      });

      const entitiesList = entities.value || entities || [];

      // ✅ FIX: Use the arrays directly (no .value)
      setData({
        tracks: {
          bm25: bm25Clusters,      // ✅ Direct array!
          hdbscan: hdbscanClusters, // ✅ Direct array!
          aggregate: aggClusters    // ✅ Direct array!
        },
        stabilityCurves: [],
        entities: entitiesList,
        totalArticles: 0,
        totalChunks: 0
      });

      console.log('✅ AFTER setData - data.tracks:', {
        bm25: data.tracks.bm25.length,
        hdbscan: data.tracks.hdbscan.length,
        aggregate: data.tracks.aggregate.length
      });

      setLoading(false);
    } catch (err) {
      console.error('❌ Pipeline loading error:', err);
      setError(err.message);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  console.log('🏁 FINAL data from usePipeline:', {
    bm25Length: data.tracks.bm25.length,
    hdbscanLength: data.tracks.hdbscan.length,
    aggregateLength: data.tracks.aggregate.length
  });

  return { ...data, loading, error, refetchEntities: fetchData };
}