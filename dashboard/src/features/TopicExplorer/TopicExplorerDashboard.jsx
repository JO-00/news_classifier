import React, { useState, useEffect, useCallback } from 'react';
import ClusterVisualizer from '../../visualization/ClusterVisualizer';
import EntitySelector from '../Entity/EntitySelector';
import EntityStats from '../Entity/EntityStats';
import QueueViewer from './QueueViewer';

export default function TopicExplorerDashboard({ initialTracks, viewMode, entities }) {
  const [tracks, setTracks] = useState(initialTracks || { bm25: [], hdbscan: [], aggregate: [] });
  const [activeTrack, setActiveTrack] = useState('bm25');
  const [selectedCluster, setSelectedCluster] = useState(null);
  const [isFetching, setIsFetching] = useState(false);
  
  // Entity-specific state
  const [selectedEntity, setSelectedEntity] = useState(null);
  const [entityData, setEntityData] = useState({
    overview: null,
    queue: [],
    posts: [],
    tracks: { bm25: [], hdbscan: [], aggregate: [] }
  });

  const currentClusters = viewMode === 'global' 
    ? tracks[activeTrack] || [] 
    : entityData.tracks[activeTrack] || [];

  // Load global tracks on mount
  useEffect(() => {
    if (viewMode === 'global' && initialTracks) {
      setTracks(prev => ({
        bm25: initialTracks.bm25?.length ? initialTracks.bm25 : prev.bm25,
        hdbscan: initialTracks.hdbscan?.length ? initialTracks.hdbscan : prev.hdbscan,
        aggregate: initialTracks.aggregate?.length ? initialTracks.aggregate : prev.aggregate,
      }));
    }
  }, [initialTracks, viewMode]);

  // Auto-select first entity
  useEffect(() => {
    if (viewMode === 'entity' && entities?.length > 0 && !selectedEntity) {
      setSelectedEntity(entities[0]);
    }
  }, [entities, viewMode, selectedEntity]);

  // Fetch entity data when selected
  useEffect(() => {
    if (viewMode === 'entity' && selectedEntity) {
      fetchEntityData(selectedEntity);
    }
  }, [selectedEntity, viewMode]);

  const fetchEntityData = async (entity) => {
    setIsFetching(true);
    try {
      const [overviewRes, queueRes, bm25Res, hdbscanRes, aggRes] = await Promise.all([
        fetch(`http://localhost:8000/api/v1/visualization/overview_entity?entity=${entity.name}`),
        fetch(`http://localhost:8000/api/v1/visualization/get_queue?entity=${entity.name}`),
        fetch(`http://localhost:8000/api/v1/pipeline/tracks/bm25`), // Global for now
        fetch(`http://localhost:8000/api/v1/pipeline/tracks/hdbscan`),
        fetch(`http://localhost:8000/api/v1/pipeline/tracks/aggregate`)
      ]);

      const [overview, queue, bm25, hdbscan, aggregate] = await Promise.all([
        overviewRes.json(),
        queueRes.json(),
        bm25Res.json(),
        hdbscanRes.json(),
        aggRes.json()
      ]);

      setEntityData({
        overview: overview,
        queue: queue.value || [],
        tracks: {
          bm25: bm25.value || [],
          hdbscan: hdbscan.value || [],
          aggregate: aggregate.value || []
        }
      });
    } catch (err) {
      console.error("Failed to fetch entity data:", err);
    } finally {
      setIsFetching(false);
    }
  };

  const handleTrackChange = async (trackId) => {
    setActiveTrack(trackId);
    setSelectedCluster(null);
    
    if (viewMode === 'global') {
      // Fetch global track if not loaded
      if (!tracks[trackId] || tracks[trackId].length === 0) {
        setIsFetching(true);
        try {
          const response = await fetch(`http://localhost:8000/api/v1/pipeline/tracks/${trackId}`);
          if (!response.ok) throw new Error("Failed to fetch track dataset.");
          const trackClusters = await response.json();
          setTracks(prev => ({ ...prev, [trackId]: trackClusters.value || [] }));
        } catch (err) {
          console.error("Failed to query track on-demand:", err);
        } finally {
          setIsFetching(false);
        }
      }
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      
      {/* Header with Entity Selector or Global label */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-slate-800 mb-6 gap-4 flex-shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-white">
              {viewMode === 'global' ? '🧩 Global Topic Explorer' : '🧩 Entity Topic Explorer'}
            </h2>
            {isFetching && (
              <span className="text-[10px] bg-cyan-950 border border-cyan-800 text-cyan-400 font-mono px-1.5 py-0.5 rounded animate-pulse">
                SYNCING...
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400">
            {viewMode === 'global' 
              ? 'Global clusters from submitted documents' 
              : 'Entity-specific clusters from social media posts'}
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          {viewMode === 'entity' && (
            <EntitySelector 
              entities={entities}
              selectedEntity={selectedEntity}
              onSelect={setSelectedEntity}
            />
          )}
          
          <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
            {['bm25', 'hdbscan', 'aggregate'].map((trackId) => (
              <button
                key={trackId}
                onClick={() => handleTrackChange(trackId)}
                className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 ${
                  activeTrack === trackId 
                    ? viewMode === 'global' 
                      ? 'bg-cyan-500 text-slate-950 shadow-lg' 
                      : 'bg-indigo-500 text-slate-950 shadow-lg'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {trackId}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Entity Stats (only in entity mode) */}
      {viewMode === 'entity' && selectedEntity && entityData.overview && (
        <EntityStats 
          entity={selectedEntity}
          overview={entityData.overview}
          queueCount={entityData.queue?.length || 0}
          clusterCounts={{
            bm25: entityData.tracks.bm25?.length || 0,
            hdbscan: entityData.tracks.hdbscan?.length || 0,
            aggregate: entityData.tracks.aggregate?.length || 0
          }}
        />
      )}

      {/* Grid Container Pane System */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 min-h-0 items-start mt-4">
        
        {/* LEFT COLUMN: MAP VISUALIZER & CLUSTER LIST */}
        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 flex flex-col h-[500px] min-h-0 w-full">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3 flex-shrink-0">
            {viewMode === 'global' ? 'Global' : `${selectedEntity?.name || 'Entity'}`} Clusters ({currentClusters.length})
          </h3>
          
          <div className="mb-4 flex-shrink-0">
            <ClusterVisualizer
              activeTrack={activeTrack}
              clusters={currentClusters}
              selectedCluster={selectedCluster}
              onSelectCluster={setSelectedCluster}
              viewMode={viewMode}
            />
          </div>
          
          {/* Cluster List */}
          <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0 custom-scrollbar">
            {currentClusters.map((cluster) => {
              const allEntities = [];
              if (cluster.entity_profile) {
                Object.values(cluster.entity_profile).forEach(m => allEntities.push(...Object.keys(m)));
              }
              return (
                <div
                  key={cluster.id}
                  onClick={() => setSelectedCluster(cluster)}
                  className={`p-3 rounded-xl border cursor-pointer transition-all duration-150 ${
                    selectedCluster?.id === cluster.id 
                      ? viewMode === 'global' 
                        ? 'bg-slate-800/80 border-cyan-500' 
                        : 'bg-slate-800/80 border-indigo-500'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="font-bold text-white text-sm">📍 {cluster.label || `Cluster #${cluster.id}`}</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Top Features: <span className="text-slate-300 italic">
                          {allEntities.slice(0, 3).join(', ') || 'N/A'}
                        </span>
                      </p>
                    </div>
                    <span className="text-[10px] font-mono bg-slate-900 text-slate-400 px-2 py-1 rounded border border-slate-800 flex-shrink-0">
                      {(cluster.chunks?.length || 0)} Chunks
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: DEEP-DIVE INSPECTOR */}
        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 flex flex-col h-[500px] min-h-0 w-full">
          {selectedCluster ? (
            <div className="flex flex-col h-full min-h-0">
              <div className="border-b border-slate-800 pb-3 mb-4 flex-shrink-0">
                <span className="text-[10px] uppercase font-mono tracking-widest text-cyan-400 bg-cyan-950/30 border border-cyan-900/50 px-2 py-0.5 rounded">
                  Cluster Deep Inspector
                </span>
                <h3 className="text-xl font-black text-white mt-2">{selectedCluster.label || `Cluster #${selectedCluster.id}`}</h3>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 pr-1 min-h-0 custom-scrollbar">
                <div>
                  <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Entity Distribution Matrix</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(selectedCluster.entity_profile || {}).map(([category, profileMap]) => (
                      <div key={category} className="p-3 bg-slate-950 rounded-lg border border-slate-800">
                        <span className="text-[9px] font-mono text-cyan-400 uppercase tracking-widest">{category} Profiles</span>
                        <div className="mt-1.5 space-y-1">
                          {Object.entries(profileMap).map(([entity, weight]) => (
                            <div key={entity} className="flex justify-between items-center text-xs">
                              <span className="text-slate-300 font-medium">{entity}</span>
                              <span className="text-slate-500 font-mono">{(weight * 100).toFixed(0)}%</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Associated Text Chunks ({(selectedCluster.chunks?.length || 0)})</h4>
                  <div className="space-y-2.5">
                    {selectedCluster.chunks?.map((chunk) => (
                      <div key={chunk.chunk_id} className="p-3.5 bg-slate-950 border border-slate-850 rounded-lg">
                        <div className="flex justify-between items-center mb-1.5 text-[10px] font-mono text-slate-500">
                          <span>ID: <span className="text-slate-300">{chunk.chunk_id}</span></span>
                          <span>Source: <span className="text-slate-300">#{chunk.article_id}</span></span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed border-l-2 border-slate-800 pl-2.5 italic">"{chunk.chunk_text}"</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center p-8 m-auto">
              <div className="w-12 h-12 rounded-full border border-dashed border-slate-800 flex items-center justify-center mx-auto mb-3 animate-pulse">
                <span className="text-slate-500 text-sm">?</span>
              </div>
              <p className="text-xs font-medium text-slate-400 max-w-xs">
                Select a cluster density cloud from the spatial canvas or side directory to unpack text chunks.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Queue Viewer (only in entity mode) */}
      {viewMode === 'entity' && selectedEntity && (
        <QueueViewer 
          entity={selectedEntity}
          queue={entityData.queue}
          onRefresh={() => fetchEntityData(selectedEntity)}
        />
      )}
    </div>
  );
}