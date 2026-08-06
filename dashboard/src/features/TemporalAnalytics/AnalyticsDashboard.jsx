import React, { useState, useEffect } from 'react';
import EntitySelector from '../Entity/EntitySelector';

export default function AnalyticsDashboard({ stabilityCurves, entities }) {
  const [selectedEntity, setSelectedEntity] = useState(null);
  const [curves, setCurves] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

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

  // Fetch stability curves when entity changes
  useEffect(() => {
    if (selectedEntity) {
      fetchCurves(selectedEntity.name);
    }
  }, [selectedEntity]);

  const fetchCurves = async (entityName) => {
    setIsLoading(true);
    try {
      const response = await fetch(
        `http://localhost:8000/api/v1/pipeline/metrics/stability?entity=${entityName}`
      );
      
      if (!response.ok) {
        throw new Error('Failed to fetch stability curves');
      }
      
      const data = await response.json();
      
      // ✅ Ensure data is always an array
      const curvesData = Array.isArray(data) ? data : (data.value || []);
      setCurves(curvesData);
    } catch (err) {
      console.error('Failed to fetch stability curves:', err);
      setCurves([]); // ✅ Always set to array on error
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefresh = () => {
    if (selectedEntity) {
      fetchCurves(selectedEntity.name);
    }
  };

  if (!selectedEntity) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-slate-400">No entities available</p>
          <p className="text-sm text-slate-500 mt-2">Add an entity to view stability curves</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full">
      {/* Header with Entity Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-slate-800 mb-6 gap-4 flex-shrink-0">
        <div>
          <h2 className="text-xl font-bold text-white">📈 Temporal Curves</h2>
          <p className="text-sm text-slate-400">Stability metrics for entity clusters over time</p>
        </div>
        <div className="flex items-center gap-3">
          <EntitySelector 
            entities={entities}
            selectedEntity={selectedEntity}
            onSelect={setSelectedEntity}
          />
          <button
            onClick={handleRefresh}
            disabled={isLoading}
            className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors flex items-center gap-1 disabled:opacity-50"
          >
            {isLoading ? '⏳ Loading...' : '🔄 Refresh'}
          </button>
        </div>
      </div>

      {/* Stability Curves Content */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-slate-400 animate-pulse">Loading stability curves...</p>
          </div>
        ) : curves.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <p className="text-slate-400">No stability data available</p>
              <p className="text-sm text-slate-500 mt-2">Run clustering to see stability metrics</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {curves.map((curve, index) => (
              <div key={index} className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4">
                <h4 className="text-sm font-semibold text-slate-300 mb-2">
                  {curve.label || `Curve ${index + 1}`}
                </h4>
                <div className="text-xs text-slate-400">
                  <pre className="text-[10px] text-slate-500 overflow-auto max-h-40">
                    {JSON.stringify(curve, null, 2)}
                  </pre>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}