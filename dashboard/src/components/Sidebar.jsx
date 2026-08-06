import React, { useState } from 'react';

export default function Sidebar({ currentView, setView, viewMode, setViewMode, entitySubView, setEntitySubView }) {
  const menuItems = [
    { id: 'articles', label: '📄 Raw Articles', mode: 'global' },
    { id: 'clusters', label: '🧩 Topic Explorer', mode: 'global' },
    { id: 'entity', label: '👤 Entity Explorer', mode: 'entity' },
    { id: 'entityManagement', label: '⚙️ Entity Management', mode: 'entity' }, // NEW
    { id: 'analytics', label: '📈 Temporal Curves', mode: 'both' }
  ];

  const entitySubViews = [
    { id: 'overview', label: '📊 Overview' },
    { id: 'clusters', label: '🧩 Clusters' },
    { id: 'posts', label: '📝 Recent Posts' },
    { id: 'search', label: '🔍 Search' }
  ];

  const isEntityMode = viewMode === 'entity';

  return (
    <aside className="w-64 bg-slate-900 text-slate-100 p-6 flex flex-col justify-between h-screen overflow-y-auto">
      <div>
        <h2 className="text-xl font-bold text-cyan-400 mb-8">🧠 ChunkFlow</h2>
        
        {/* Mode Toggle */}
        <div className="mb-6 bg-slate-950 p-1 rounded-xl border border-slate-800 flex">
          <button
            onClick={() => {
              setViewMode('global');
              setView('clusters');
            }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
              viewMode === 'global' 
                ? 'bg-cyan-500 text-slate-950' 
                : 'text-slate-400 hover:text-white'
            }`}
          >
            🌐 Global
          </button>
          <button
            onClick={() => {
              setViewMode('entity');
              setView('entity');
              setEntitySubView('overview');
            }}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
              viewMode === 'entity' 
                ? 'bg-indigo-500 text-slate-950' 
                : 'text-slate-400 hover:text-white'
            }`}
          >
            👤 Entity
          </button>
        </div>

        <nav className="flex flex-col gap-2">
          {menuItems.map((item) => {
            // Skip entity items if not in entity mode
            if (item.mode === 'entity' && !isEntityMode) return null;
            // Skip global items if in entity mode
            if (item.mode === 'global' && isEntityMode) return null;
            
            const isActive = currentView === item.id;
            
            return (
              <button
                key={item.id}
                onClick={() => {
                  setView(item.id);
                  if (item.id === 'entity' && isEntityMode) {
                    setEntitySubView('overview');
                  }
                  if (item.id === 'entityManagement') {
                    // Don't change sub-view for management
                  }
                }}
                className={`text-left p-3 rounded-lg transition-colors font-medium ${
                  isActive 
                    ? isEntityMode 
                      ? 'bg-indigo-950 text-indigo-400 border-l-4 border-indigo-400' 
                      : 'bg-cyan-950 text-cyan-400 border-l-4 border-cyan-400'
                    : 'hover:bg-slate-800 text-slate-400'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Entity Sub-views (only when in entity mode and on entity view) */}
        {isEntityMode && currentView === 'entity' && (
          <div className="mt-4 ml-3 border-l-2 border-slate-700 pl-3 space-y-1">
            {entitySubViews.map((subView) => (
              <button
                key={subView.id}
                onClick={() => setEntitySubView(subView.id)}
                className={`block w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                  entitySubView === subView.id 
                    ? 'bg-indigo-950/50 text-indigo-300' 
                    : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/50'
                }`}
              >
                {subView.label}
              </button>
            ))}
          </div>
        )}
      </div>
      
      <div className="text-xs text-slate-500 border-t border-slate-800 pt-4">
        {viewMode === 'global' ? 'Global Pipeline' : 'Entity Pipeline'} • v2.0
      </div>
    </aside>
  );
}