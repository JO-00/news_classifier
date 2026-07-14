import React from 'react';

export default function Sidebar({ currentView, setView }) {
  const menuItems = [
    { id: 'articles', label: '📄 Raw Articles' },
    { id: 'clusters', label: '🧩 Topic Explorer' },
    { id: 'analytics', label: '📈 Temporal Curves' }
  ];

  return (
    <aside className="w-64 bg-slate-900 text-slate-100 p-6 flex flex-col justify-between">
      <div>
        <h2 className="text-xl font-bold text-cyan-400 mb-8">🧠 ChunkFlow</h2>
        <nav className="flex flex-col gap-2">
          {menuItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setView(item.id)}
              className={`text-left p-3 rounded-lg transition-colors font-medium ${
                currentView === item.id 
                  ? 'bg-cyan-950 text-cyan-400 border-l-4 border-cyan-400' 
                  : 'hover:bg-slate-800 text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
      
      <div className="text-xs text-slate-500 border-t border-slate-800 pt-4">
        Pipeline Active • v1.0
      </div>
    </aside>
  );
}