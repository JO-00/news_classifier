import React from 'react';
import QueueViewer from '../TopicExplorer/QueueViewer';

export default function EntityOverview({ entity, overview, queue, isLoading, onRefresh }) {
  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto space-y-4">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 flex-shrink-0">
        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider">Total Posts</p>
              <p className="text-2xl font-bold text-white mt-1">
                {overview?.post_count || 0}
              </p>
            </div>
            <div className="w-10 h-10 rounded-full bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              📝
            </div>
          </div>
        </div>

        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider">Queue Size</p>
              <p className="text-2xl font-bold text-white mt-1">{queue?.length || 0}</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
              📋
            </div>
          </div>
        </div>

        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider">Sources</p>
              <p className="text-2xl font-bold text-white mt-1">
                {entity?.sources?.length || 0}
              </p>
            </div>
            <div className="w-10 h-10 rounded-full bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
              🔗
            </div>
          </div>
        </div>

        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider">Status</p>
              <p className="text-2xl font-bold text-green-400 mt-1 flex items-center gap-2">
                <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse inline-block"></span>
                Active
              </p>
            </div>
            <div className="w-10 h-10 rounded-full bg-green-500/20 border border-green-500/30 flex items-center justify-center text-green-400">
              ✓
            </div>
          </div>
        </div>
      </div>

      {/* Source Details */}
      {entity?.sources && entity.sources.length > 0 && (
        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 flex-shrink-0">
          <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Data Sources</h4>
          <div className="flex flex-wrap gap-2">
            {entity.sources.map((source, idx) => (
              <div key={idx} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm">
                <span className="text-slate-300">{source.type}</span>
                <span className="text-slate-500 ml-2 font-mono text-xs">{source.identifier}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Queue Viewer */}
      <QueueViewer 
        entity={entity}
        queue={queue}
        onRefresh={onRefresh}
      />
    </div>
  );
}