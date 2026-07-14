import React, { useState } from 'react';

export default function IngestionDashboard({ onPipelineSuccess }) {
  const [file, setFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [logs, setLogs] = useState([]);

  const addLog = (message) => {
    setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${message}`]);
  };

  const handleFileChange = (e) => {
    if (e.target.files[0]) {
      setFile(e.target.files[0]);
      addLog(`Asset selected: ${e.target.files[0].name}`);
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;

    setIsProcessing(true);
    addLog("Initializing raw ingestion stream...");
    addLog("Slicing text into sliding windows...");

    const formData = new FormData();
    formData.append("file", file);

    try {
      // 📡 Change this URL to match your real local Python API port
      const response = await fetch("http://localhost:8000/api/v1/pipeline/ingest", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) throw new Error("Backend pipeline processing crash.");

      const freshClusterData = await response.json();
      addLog("Embeddings computed. Topographic mapping resolved successfully!");
      
      // Pass the Pydantic-shaped JSON output back up to App.jsx to update global state
      if (onPipelineSuccess) {
        onPipelineSuccess(freshClusterData);
      }
      
    } catch (err) {
      addLog(`⚠️ Critical Error: ${err.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="border-b border-slate-800 pb-4 mb-6">
        <h2 className="text-xl font-bold text-white">📄 Raw Ingestion Pipeline</h2>
        <p className="text-sm text-slate-400">Stream text documents directly into the embedding and clustering engine</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
        
        {/* Upload Action Panel */}
        <div className="lg:col-span-1 bg-slate-950/40 border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <form onSubmit={handleUpload} className="space-y-4">
            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-2">
                Select Text Asset (.txt, .json)
              </label>
              <input 
                type="file" 
                accept=".txt,.json"
                onChange={handleFileChange}
                disabled={isProcessing}
                className="w-full text-xs text-slate-400 bg-slate-950 border border-slate-800 rounded-lg p-2.5 file:mr-4 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-mono file:bg-cyan-950 file:text-cyan-400 cursor-pointer disabled:opacity-50"
              />
            </div>
            
            <button 
              type="submit"
              disabled={!file || isProcessing}
              className="w-full bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-600 text-slate-950 font-bold py-2.5 px-4 rounded-xl text-xs uppercase tracking-wider font-mono transition-all duration-150 shadow-lg"
            >
              {isProcessing ? '⚡ Processing Vector Space...' : '🚀 Run Chunkflow Pipeline'}
            </button>
          </form>

          <div className="text-[10px] text-slate-500 font-mono bg-slate-950 p-3 rounded-lg border border-slate-900 mt-4 leading-relaxed">
            Method slices structural boundaries, extracts deep language token mappings, and updates comparative topology metrics dynamically.
          </div>
        </div>

        {/* Real-time Processing Logs terminal */}
        <div className="lg:col-span-2 bg-slate-950 border border-slate-850 rounded-xl p-4 flex flex-col min-h-0">
          <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500 mb-2 block">
            Pipeline Activity Stream
          </span>
          <div className="flex-1 bg-slate-900/50 rounded-lg p-4 font-mono text-[11px] text-slate-400 overflow-y-auto space-y-1.5 border border-slate-900">
            {logs.length === 0 ? (
              <p className="text-slate-600 italic">No stream execution triggered yet. Awaiting payload submission...</p>
            ) : (
              logs.map((log, i) => (
                <p key={i} className={log.includes('⚠️') ? 'text-red-400' : log.includes('successfully') ? 'text-emerald-400' : 'text-slate-400'}>
                  {log}
                </p>
              ))
            )}
          </div>
        </div>

      </div>
    </div>
  );
}