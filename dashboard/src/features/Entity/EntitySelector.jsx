import React from 'react';

export default function EntitySelector({ entities, selectedEntity, onSelect }) {
  if (!entities || entities.length === 0) {
    return (
      <div className="text-xs text-slate-400 bg-slate-950 px-3 py-2 rounded-lg border border-slate-800">
        No entities found
      </div>
    );
  }

  return (
    <div className="relative">
      <select
        value={selectedEntity?.name || ''}
        onChange={(e) => {
          const entity = entities.find(ent => ent.name === e.target.value);
          if (entity) onSelect(entity);
        }}
        className="bg-slate-950 text-slate-100 border border-slate-800 rounded-xl px-4 py-2 text-sm font-medium focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 appearance-none cursor-pointer hover:border-slate-600 transition-colors pr-10"
      >
        {entities.map((entity) => (
          <option key={entity.name} value={entity.name} className="bg-slate-900">
            {entity.name} {entity.sources?.length > 0 ? `(${entity.sources.length} sources)` : ''}
          </option>
        ))}
      </select>
      <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
        <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  );
}