import React, { useState } from 'react';
import ClusterVisualizer from '../../visualization/ClusterVisualizer';

export default function EntityClusters({ entity, tracks, isLoading }) {
  const [activeTrack, setActiveTrack] = useState('bm25');
  const [selectedCluster, setSelectedCluster] = useState(null);

  const currentClusters = tracks[activeTrack] || [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-slate-400 animate-pulse">Loading clusters...</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Track Switcher */}
      <div className="flex bg-slate-950 p-1 rounded-xl border border-slate-800 mb-4 flex-shrink-0 self-start">
        {['bm25', 'hdbscan', 'aggregate'].map((trackId) => (
          <button
            key={trackId}
            onClick={() => {
              setActiveTrack(trackId);
              setSelectedCluster(null);
            }}
            className={`px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 ${
              activeTrack === trackId 
                ? 'bg-indigo-500 text-slate-950 shadow-lg' 
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {trackId}
          </button>
        ))}
      </div>

      {/* Cluster Visualizer */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-6 min-h-0">
        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 flex flex-col h-[500px] min-h-0">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3 flex-shrink-0">
            {entity?.name} Clusters ({currentClusters.length})
          </h3>
          
          <div className="flex-1 min-h-0">
            <ClusterVisualizer
              activeTrack={activeTrack}
              clusters={currentClusters}
              selectedCluster={selectedCluster}
              onSelectCluster={setSelectedCluster}
              viewMode="entity"
            />
          </div>
        </div>

        {/* Cluster Inspector */}
        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 flex flex-col h-[500px] min-h-0 overflow-y-auto">
          {selectedCluster ? (
            <div className="flex flex-col h-full">
              <div className="border-b border-slate-800 pb-3 mb-4 flex-shrink-0">
                <span className="text-[10px] uppercase font-mono tracking-widest text-indigo-400 bg-indigo-950/30 border border-indigo-900/50 px-2 py-0.5 rounded">
                  Cluster Details
                </span>
                <h3 className="text-xl font-black text-white mt-2">
                  {selectedCluster.label || `Cluster #${selectedCluster.id}`}
                </h3>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 pr-1 custom-scrollbar">
                <div>
                  <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Entity Distribution</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {Object.entries(selectedCluster.entity_profile || {}).map(([category, profileMap]) => (
                      <div key={category} className="p-3 bg-slate-950 rounded-lg border border-slate-800">
                        <span className="text-[9px] font-mono text-indigo-400 uppercase tracking-widest">{category}</span>
                        <div className="mt-1.5 space-y-1">
                          {Object.entries(profileMap).map(([entityName, weight]) => (
                            <div key={entityName} className="flex justify-between items-center text-xs">
                              <span className="text-slate-300 font-medium">{entityName}</span>
                              <span className="text-slate-500 font-mono">{(weight * 100).toFixed(0)}%</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                    Posts ({selectedCluster.chunks?.length || 0})
                  </h4>
                  <div className="space-y-2.5">
                    {selectedCluster.chunks?.map((chunk) => (
                      <div key={chunk.chunk_id} className="p-3.5 bg-slate-950 border border-slate-850 rounded-lg">
                        <div className="flex justify-between items-center mb-1.5 text-[10px] font-mono text-slate-500">
                          <span>
                            {chunk.chunk_id 
                              ? <>ID: <span className="text-slate-300">{chunk.chunk_id}</span></>
                              : <>date: <span className="text-slate-300">{chunk.published_at}</span></>
                            }
                          </span>
                          <span>Source: <span className="text-slate-300">#{chunk.article_id}</span></span>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed border-l-2 border-slate-800 pl-2.5 italic">
                          "{chunk.chunk_text || chunk.title.replace("…more" , "")}"
                        </p>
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
                Select a cluster from the visualization to inspect its details
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}