import React, { useState } from 'react';
import Sidebar from './components/Sidebar';
import { usePipeline } from './hooks/usePipeline';
import AnalyticsDashboard from './features/TemporalAnalytics/AnalyticsDashboard';
import IngestionDashboard from './features/Ingestion/IngestionDashboard';
import TopicExplorerDashboard from './features/TopicExplorer/TopicExplorerDashboard';
import EntityDashboard from './features/Entity/EntityDashboard';
import EntityManagement from './features/Entity/EntityManagement'; // NEW

export default function App() {
  const [currentView, setView] = useState('clusters');
  const [viewMode, setViewMode] = useState('global');
  const [entitySubView, setEntitySubView] = useState('overview');

  const { tracks, stabilityCurves, loading, error, entities, refetchEntities } = usePipeline();

  if (loading) {
    return (
      <div className="flex h-screen w-screen bg-slate-950 text-cyan-400 items-center justify-center font-bold">
        <div className="text-center">
          <p className="animate-pulse text-lg mb-2">⚡ Extracting Cluster Profiles...</p>
          <span className="text-xs text-slate-500">Processing vector schema mappings</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-screen w-screen bg-slate-950 text-red-400 items-center justify-center">
        <p className="font-bold">⚠️ Data Stream Error: {error}</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      <Sidebar 
        currentView={currentView} 
        setView={setView}
        viewMode={viewMode}
        setViewMode={setViewMode}
        entitySubView={entitySubView}
        setEntitySubView={setEntitySubView}
      />

      <main className="flex-1 p-8 flex flex-col overflow-hidden">
        <header className="mb-6 flex-shrink-0">
          <h1 className="text-3xl font-black tracking-tight text-white">
            {viewMode === 'global' ? '🌐 Pipeline Workspace' : '👤 Entity Workspace'}
          </h1>
          <p className="text-slate-400">
            {viewMode === 'global' 
              ? 'Global clustering for submitted documents' 
              : `Entity-specific clustering for social media posts`}
          </p>
        </header>

        <div className="flex-1 flex flex-col min-h-0 bg-slate-900 rounded-2xl border border-slate-800 p-6">
          
          {currentView === 'articles' && (
            <IngestionDashboard 
              onPipelineSuccess={(newPipelinePayload) => {
                console.log("New cluster state loaded:", newPipelinePayload);
              }} 
            />
          )}

          {currentView === 'analytics' && (
            <AnalyticsDashboard 
              stabilityCurves={stabilityCurves} 
              entities={entities}
            />
          )}

          {currentView === 'clusters' && viewMode === 'global' && (
            <TopicExplorerDashboard 
              initialTracks={tracks}
              viewMode="global"
              entities={entities}
            />
          )}

          {currentView === 'entity' && viewMode === 'entity' && (
            <EntityDashboard 
              entities={entities}
              subView={entitySubView}
              tracks={tracks}
              onEntityUpdate={refetchEntities}
            />
          )}

          {currentView === 'entityManagement' && viewMode === 'entity' && (
            <EntityManagement 
              entities={entities}
              onEntityUpdate={refetchEntities}
            />
          )}

        </div>
      </main>
    </div>
  );
}