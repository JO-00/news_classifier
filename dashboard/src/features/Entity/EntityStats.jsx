import React from 'react';

export default function EntityStats({ entity, overview, queueCount, clusterCounts }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4 flex-shrink-0">
      <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider">Entity</p>
            <p className="text-lg font-bold text-white mt-1">{entity.name}</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 text-sm font-mono">
            {entity.sources?.length || 0}
          </div>
        </div>
      </div>

      <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider">Queue Size</p>
            <p className="text-lg font-bold text-white mt-1">{queueCount}</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 text-sm font-mono">
            📋
          </div>
        </div>
      </div>

      <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider">Total Clusters</p>
            <p className="text-lg font-bold text-white mt-1">
              {clusterCounts.bm25 + clusterCounts.hdbscan + clusterCounts.aggregate}
            </p>
          </div>
          <div className="w-10 h-10 rounded-full bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400 text-sm font-mono">
            🧩
          </div>
        </div>
        <div className="flex gap-2 mt-2 text-[10px] font-mono text-slate-500">
          <span>BM25: {clusterCounts.bm25}</span>
          <span>HDBSCAN: {clusterCounts.hdbscan}</span>
          <span>AGG: {clusterCounts.aggregate}</span>
        </div>
      </div>

      <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400 uppercase tracking-wider">Status</p>
            <p className="text-lg font-bold text-green-400 mt-1 flex items-center gap-2">
              <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse inline-block"></span>
              Active
            </p>
          </div>
          <div className="w-10 h-10 rounded-full bg-green-500/20 border border-green-500/30 flex items-center justify-center text-green-400 text-sm font-mono">
            ✓
          </div>
        </div>
      </div>
    </div>
  );
}