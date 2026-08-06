import React, { useState } from 'react';

export default function QueueViewer({ entity, queue, onRefresh }) {
  const [isExpanded, setIsExpanded] = useState(false);

  if (!queue || queue.length === 0) {
    return (
      <div className="mt-4 bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-slate-400">📋 Waiting Queue</span>
            <span className="text-xs text-slate-500">Empty</span>
          </div>
          <button
            onClick={onRefresh}
            className="text-xs text-slate-400 hover:text-white transition-colors"
          >
            🔄 Refresh
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 flex-shrink-0">
      <div className="flex items-center justify-between">
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="flex items-center gap-3 hover:text-white transition-colors"
        >
          <span className="text-sm font-medium text-slate-400">📋 Waiting Queue</span>
          <span className="text-xs bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded-full font-mono">
            {queue.length} items
          </span>
          <span className="text-slate-500 text-xs">
            {isExpanded ? '▼' : '▶'}
          </span>
        </button>
        <button
          onClick={onRefresh}
          className="text-xs text-slate-400 hover:text-white transition-colors"
        >
          🔄 Refresh
        </button>
      </div>

      {isExpanded && (
        <div className="mt-3 space-y-2 max-h-40 overflow-y-auto">
          {queue.map((item, index) => (
            <div key={index} className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <p className="text-sm text-slate-300">{item.title || 'Untitled'}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {item.author || 'Unknown author'} • {item.source || 'Unknown source'}
                  </p>
                </div>
                <span className="text-[10px] font-mono text-slate-600 bg-slate-900 px-2 py-0.5 rounded border border-slate-800 whitespace-nowrap ml-2">
                  #{index + 1}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}