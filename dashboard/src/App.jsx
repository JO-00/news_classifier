import React, { useState } from 'react';
import Sidebar from './components/Sidebar';
import { usePipeline } from './hooks/usePipeline';
import AnalyticsDashboard from './features/TemporalAnalytics/AnalyticsDashboard';
import ClusterVisualizer from './visualization/ClusterVisualizer';
import IngestionDashboard from './features/Ingestion/IngestionDashboard';
import TopicExplorerDashboard from './features/TopicExplorer/TopicExplorerDashboard';

export default function App() {
  const [currentView, setView] = useState('clusters');
  const [activeTrack, setActiveTrack] = useState('bm25');
  const [selectedCluster, setSelectedCluster] = useState(null);

  const { tracks, stabilityCurves, loading, error } = usePipeline();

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

  const currentClusters = tracks[activeTrack] || [];

  return (
    <div className="flex h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      <Sidebar currentView={currentView} setView={setView} />

      <main className="flex-1 p-8 flex flex-col overflow-hidden">
        <header className="mb-6 flex-shrink-0">
          <h1 className="text-3xl font-black tracking-tight text-white">Pipeline Workspace</h1>
          <p className="text-slate-400">System overview and multi-track topic diagnostics</p>
        </header>

        <div className="flex-1 flex flex-col min-h-0 bg-slate-900 rounded-2xl border border-slate-800 p-6">
          
        {currentView === 'articles' && (
        <IngestionDashboard 
            onPipelineSuccess={(newPipelinePayload) => {
            // This callback executes when your python backend successfully maps everything
            console.log("New cluster state loaded:", newPipelinePayload);
            // Eventually you'll trigger a state setter here to re-render the app:
            // setGlobalTracks(newPipelinePayload.tracks);
            }} 
        />
        )}

          {currentView === 'analytics' && (
            <AnalyticsDashboard stabilityCurves={stabilityCurves} />
          )}

          
          {/* VIEW B: TOPIC EXPLORER WORKSPACE */}
          {currentView === 'clusters' && (
            <TopicExplorerDashboard initialTracks={tracks} />
          )}
              
            
         

        </div>
      </main>
    </div>
  );
}