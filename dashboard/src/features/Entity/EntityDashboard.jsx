import React, { useState, useEffect } from 'react';
import EntitySelector from './EntitySelector';
import EntityOverview from './EntityOverview';
import EntityClusters from './EntityClusters';
import EntityPosts from './EntityPosts';
import EntitySearch from './EntitySearch';

export default function EntityDashboard({ entities, subView, tracks, onEntityUpdate }) {
  const [selectedEntity, setSelectedEntity] = useState(null);
  const [entityData, setEntityData] = useState({
    overview: null,
    queue: [],
    posts: [],
    tracks: { bm25: [], hdbscan: [], aggregate: [] }
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isReclustering, setIsReclustering] = useState(false);

  // Auto-select first entity
  useEffect(() => {
    let entityList = entities;
    if (entities && entities.value) {
      entityList = entities.value;
    }
    
    if (entityList?.length > 0 && !selectedEntity) {
      setSelectedEntity(entityList[0]);
    }
  }, [entities, selectedEntity]);

  // Fetch entity data when entity changes OR subView changes
  useEffect(() => {
    if (selectedEntity) {
      fetchEntityData(selectedEntity);
      
      if (subView === 'clusters') {
        fetchEntityClusters(selectedEntity);
      }
    }
  }, [selectedEntity, subView]);

  const fetchEntityData = async (entity) => {
    setIsLoading(true);
    try {
      const [overviewRes, queueRes] = await Promise.all([
        fetch(`http://localhost:8000/api/v1/visualization/overview_entity?entity=${entity.name}`),
        fetch(`http://localhost:8000/api/v1/visualization/get_queue?entity=${entity.name}`)
      ]);

      const [overview, queue] = await Promise.all([
        overviewRes.json(),
        queueRes.json()
      ]);

      setEntityData(prev => ({
        ...prev,
        overview: overview || {},
        queue: queue.value || []
      }));
    } catch (err) {
      console.error("Failed to fetch entity data:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchEntityClusters = async (entity) => {
    try {
      const [bm25Res, hdbscanRes, aggRes] = await Promise.all([
        fetch(`http://localhost:8000/api/v1/entity/pipeline/tracks/bm25?entity=${entity.name}`),
        fetch(`http://localhost:8000/api/v1/entity/pipeline/tracks/hdbscan?entity=${entity.name}`),
        fetch(`http://localhost:8000/api/v1/entity/pipeline/tracks/aggregate?entity=${entity.name}`)
      ]);

      const bm25Data = await bm25Res.json();
      const hdbscanData = await hdbscanRes.json();
      const aggData = await aggRes.json();

      const bm25Clusters = Array.isArray(bm25Data) ? bm25Data : (bm25Data.value || []);
      const hdbscanClusters = Array.isArray(hdbscanData) ? hdbscanData : (hdbscanData.value || []);
      const aggClusters = Array.isArray(aggData) ? aggData : (aggData.value || []);

      console.log('Entity clusters loaded:', {
        bm25: bm25Clusters.length,
        hdbscan: hdbscanClusters.length,
        aggregate: aggClusters.length
      });

      setEntityData(prev => ({
        ...prev,
        tracks: {
          bm25: bm25Clusters,
          hdbscan: hdbscanClusters,
          aggregate: aggClusters
        }
      }));
    } catch (err) {
      console.error("Failed to fetch entity clusters:", err);
    }
  };

  const handleRecluster = async (entity) => {
    if (!entity) return;
    
    const confirmRecluster = window.confirm(
      `⚠️ This will recluster ALL posts for "${entity.name}".\n\nThis may take a while. Continue?`
    );
    
    if (!confirmRecluster) return;

    setIsReclustering(true);
    
    try {
      const trackTypes = ['bm25', 'hdbscan', 'aggregate'];
      
      // Call recluster for all three track types
      const results = await Promise.all(
        trackTypes.map(async (trackType) => {
          const response = await fetch(
            `http://localhost:8000/api/v1/entity/recluster/${trackType}?entity=${entity.name}`,
            { method: 'POST' }
          );
          const data = await response.json();
          return { trackType, ...data };
        })
      );

      console.log('Recluster results:', results);
      
      // Check if all succeeded
      const allSuccess = results.every(r => r.status === 'success');
      
      if (allSuccess) {
        alert(`✅ Reclustering complete for "${entity.name}"!`);
        // Refresh clusters after reclustering
        await fetchEntityClusters(entity);
        if (onEntityUpdate) onEntityUpdate();
      } else {
        const failed = results.filter(r => r.status !== 'success').map(r => r.trackType).join(', ');
        alert(`⚠️ Reclustering partially failed for: ${failed}`);
      }
    } catch (err) {
      console.error("Failed to recluster:", err);
      alert(`❌ Reclustering failed: ${err.message}`);
    } finally {
      setIsReclustering(false);
    }
  };

  const handleRefresh = () => {
    if (selectedEntity) {
      fetchEntityData(selectedEntity);
      if (subView === 'clusters') {
        fetchEntityClusters(selectedEntity);
      }
    }
  };

  const renderSubView = () => {
    switch (subView) {
      case 'overview':
        return (
          <EntityOverview 
            entity={selectedEntity}
            overview={entityData.overview}
            queue={entityData.queue}
            isLoading={isLoading}
            onRefresh={handleRefresh}
          />
        );
      case 'clusters':
        return (
          <EntityClusters 
            entity={selectedEntity}
            tracks={entityData.tracks}
            isLoading={isLoading}
          />
        );
      case 'posts':
        return (
          <EntityPosts 
            entity={selectedEntity}
            source={selectedEntity?.sources?.[0]}
          />
        );
      case 'search':
        return (
          <EntitySearch 
            entity={selectedEntity}
          />
        );
      default:
        return <EntityOverview entity={selectedEntity} />;
    }
  };

  if (!selectedEntity) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-slate-400">No entities available</p>
          <p className="text-sm text-slate-500 mt-2">Entities: {entities?.length || 0} found</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full">
      {/* Entity Selector Bar - fixed at top */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-slate-800 mb-6 gap-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          <EntitySelector 
            entities={entities}
            selectedEntity={selectedEntity}
            onSelect={setSelectedEntity}
          />
          {isLoading && (
            <span className="text-[10px] bg-indigo-950 border border-indigo-800 text-indigo-400 font-mono px-1.5 py-0.5 rounded animate-pulse">
              LOADING...
            </span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={handleRefresh}
            className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors flex items-center gap-1"
          >
            🔄 Refresh
          </button>
          
          {/* 🔴 BLOODY RED RECLUSTER BUTTON */}
          <button
            onClick={() => handleRecluster(selectedEntity)}
            disabled={isReclustering}
            className={`text-xs font-bold uppercase tracking-wider px-4 py-2 rounded-lg transition-all flex items-center gap-2 ${
              isReclustering 
                ? 'bg-red-950/50 text-red-400 cursor-not-allowed border border-red-800/50' 
                : 'bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-900/30 border border-red-500 hover:border-red-400'
            }`}
          >
            {isReclustering ? (
              <>
                <span className="animate-spin">⟳</span>
                Reclustering...
              </>
            ) : (
              <>
                <span>⚡</span>
                Recluster Everything
              </>
            )}
          </button>
          
          <span className="text-xs text-slate-500">
            {entityData.overview?.post_count || 0} posts
          </span>
          <span className="text-xs text-slate-500">
            • {entityData.queue?.length || 0} in queue
          </span>
        </div>
      </div>

      {/* Render the selected sub-view - takes remaining height */}
      <div className="flex-1 min-h-0">
        {renderSubView()}
      </div>
    </div>
  );
}