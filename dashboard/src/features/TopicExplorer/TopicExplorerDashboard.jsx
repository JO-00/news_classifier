import React, { useState , useEffect } from 'react';
import ClusterVisualizer from '../../visualization/ClusterVisualizer';

export default function TopicExplorerDashboard({ initialTracks }) {
  const [tracks, setTracks] = useState(initialTracks || { bm25: [], hdbscan: [], aggregate: [] });
  const [activeTrack, setActiveTrack] = useState('bm25');
  const [selectedCluster, setSelectedCluster] = useState(null);
  const [isFetching, setIsFetching] = useState(false);

  const currentClusters = tracks[activeTrack] || [];

  useEffect(() => {
    if (initialTracks) {
      setTracks(prev => ({
        bm25: initialTracks.bm25?.length ? initialTracks.bm25 : prev.bm25,
        hdbscan: initialTracks.hdbscan?.length ? initialTracks.hdbscan : prev.hdbscan,
        aggregate: initialTracks.aggregate?.length ? initialTracks.aggregate : prev.aggregate,
      }));
    }
  }, [initialTracks]);

  const handleTrackChange = async (trackId) => {
    setActiveTrack(trackId);
    setSelectedCluster(null);
    
    if (!tracks[trackId] || tracks[trackId].length === 0) {
      setIsFetching(true);
      try {
        const response = await fetch(`http://localhost:8000/api/v1/pipeline/tracks/${trackId}`);
        if (!response.ok) throw new Error("Failed to fetch track dataset.");
        const trackClusters = await response.json();
        
        setTracks(prev => ({ ...prev, [trackId]: trackClusters }));
      } catch (err) {
        console.error("Failed to query track on-demand:", err);
      } finally {
        setIsFetching(false);
      }
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      
      {/* Switcher Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-slate-800 mb-6 gap-4 flex-shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-white">🧩 Topic Explorer Workspace</h2>
            {isFetching && (
              <span className="text-[10px] bg-cyan-950 border border-cyan-800 text-cyan-400 font-mono px-1.5 py-0.5 rounded animate-pulse">
                SYNCING...
              </span>
            )}
          </div>
          <p className="text-sm text-slate-400">Iterate and inspect alternative high-dimensional text groupings</p>
        </div>
        
        <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800">
          {['bm25', 'hdbscan', 'aggregate'].map((trackId) => (
            <button
              key={trackId}
              onClick={() => handleTrackChange(trackId)}
              className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 ${
                activeTrack === trackId ? 'bg-cyan-500 text-slate-950 shadow-lg' : 'text-slate-400 hover:text-white'
              }`}
            >
              {trackId}
            </button>
          ))}
        </div>
      </div>

      {/* Grid Container Pane System */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 min-h-0 items-start">
        
        {/* 🧩 LEFT COLUMN: MAP VISUALIZER & GENERAL SEARCH LIST */}
        {/* 🛠️ Explicit h-[640px] matching set here */}
        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 flex flex-col h-[500px] min-h-0 w-full">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3 flex-shrink-0">
            Topology Track Clusters ({currentClusters.length})
          </h3>
          
          <div className="mb-4 flex-shrink-0">
            <ClusterVisualizer
              activeTrack={activeTrack}
              clusters={currentClusters}
              selectedCluster={selectedCluster}
              onSelectCluster={setSelectedCluster}
            />
          </div>
          
          {/* Scrollable Container Window */}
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
                    selectedCluster?.id === cluster.id ? 'bg-slate-800/80 border-cyan-500' : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="font-bold text-white text-sm">📍 {cluster.label || `Cluster #${cluster.id}`}</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">Top Features: <span className="text-slate-300 italic">{allEntities.slice(0, 3).join(', ') || 'N/A'}</span></p>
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

        {/* 🔍 RIGHT COLUMN: DEEP-DIVE INSPECTOR */}
        {/* 🛠️ Balanced h-[640px] applied here */}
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
                          <span>Source Art: <span className="text-slate-300">#{chunk.article_id}</span></span>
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
    </div>
  );
}