import React, { useState } from 'react';

export default function IngestionDashboard({ onPipelineSuccess }) {
  const [files, setFiles] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [logs, setLogs] = useState([]);
  const [uploadProgress, setUploadProgress] = useState({});

  const BATCH_SIZE = 5;

  const addLog = (message, type = 'info') => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs((prev) => [...prev, { timestamp, message, type }]);
  };

  const handleFileChange = (e) => {
    const selectedFiles = Array.from(e.target.files);
    if (selectedFiles.length > 0) {
      setFiles(prev => [...prev, ...selectedFiles]);
      selectedFiles.forEach(file => {
        addLog(`Asset selected: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`, 'info');
      });
    }
  };

  const removeFile = (index) => {
    const fileName = files[index].name;
    setFiles(prev => prev.filter((_, i) => i !== index));
    addLog(`Removed: ${fileName}`, 'warning');
  };

  const clearAllFiles = () => {
    setFiles([]);
    addLog('Cleared all files from queue', 'warning');
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (files.length === 0) return;

    setIsProcessing(true);
    addLog(`Starting batch ingestion for ${files.length} file(s)...`, 'info');
    
    const BATCH_SIZE = 5;
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < files.length; i += BATCH_SIZE) {
      const batch = files.slice(i, i + BATCH_SIZE);
      const batchNumber = Math.floor(i / BATCH_SIZE) + 1;
      const totalBatches = Math.ceil(files.length / BATCH_SIZE);
      
      addLog(`📦 Processing batch ${batchNumber}/${totalBatches} (${batch.length} files)...`, 'info');
      
      const formData = new FormData();
      batch.forEach(file => {
        formData.append("files", file);
        setUploadProgress(prev => ({ ...prev, [file.name]: 'uploading' }));
      });

      try {
        const response = await fetch("http://localhost:8000/api/v1/pipeline/ingest", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          throw new Error(`Batch ${batchNumber} failed with status ${response.status}`);
        }

        const data = await response.json();
        
        // Mark all files in batch as done
        batch.forEach(file => {
          setUploadProgress(prev => ({ ...prev, [file.name]: 'done' }));
          addLog(`✅ ${file.name} ingested successfully`, 'success');
        });
        
        successCount += batch.length;
        
        // Update global state ONCE per batch with the updated clusters
        if (onPipelineSuccess) {
          onPipelineSuccess(data);
        }
        
        addLog(`📦 Batch ${batchNumber} complete!`, 'success');
        
      } catch (err) {
        failCount += batch.length;
        batch.forEach(file => {
          setUploadProgress(prev => ({ ...prev, [file.name]: 'failed' }));
          addLog(`❌ ${file.name} failed: ${err.message}`, 'error');
        });
        addLog(`📦 Batch ${batchNumber} failed: ${err.message}`, 'error');
      }
    }

    // Final summary
    if (successCount > 0 && failCount === 0) {
      addLog(`🎉 All ${successCount} file(s) processed successfully!`, 'success');
    } else if (successCount > 0 && failCount > 0) {
      addLog(`⚠️ ${successCount} succeeded, ${failCount} failed`, 'warning');
    } else {
      addLog(`💥 All ${failCount} file(s) failed to process`, 'error');
    }

    setIsProcessing(false);
    
    if (failCount === 0) {
      setTimeout(() => {
        setFiles([]);
        setUploadProgress({});
        addLog('Cleared file queue after successful batch', 'info');
      }, 2000);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="border-b border-slate-800 pb-4 mb-6">
        <h2 className="text-xl font-bold text-white">📄 Raw Ingestion Pipeline</h2>
        <p className="text-sm text-slate-400">Stream multiple text documents directly into the embedding and clustering engine</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
        
        {/* Upload Action Panel */}
        <div className="lg:col-span-1 bg-slate-950/40 border border-slate-800 rounded-xl p-5 flex flex-col">
          <form onSubmit={handleUpload} className="space-y-4 flex-1 flex flex-col">
            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-2">
                Select Text Assets (.txt, .pdf) — multiple allowed
              </label>
              <input 
                type="file" 
                accept=".txt,.pdf"
                multiple
                onChange={handleFileChange}
                disabled={isProcessing}
                className="w-full text-xs text-slate-400 bg-slate-950 border border-slate-800 rounded-lg p-2.5 file:mr-4 file:py-1 file:px-2.5 file:rounded file:border-0 file:text-xs file:font-mono file:bg-cyan-950 file:text-cyan-400 cursor-pointer disabled:opacity-50"
              />
            </div>

            {/* File Queue */}
            {files.length > 0 && (
              <div className="flex-1 overflow-y-auto max-h-48 space-y-1.5 pr-1 custom-scrollbar">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[10px] font-mono text-slate-500">
                    {files.length} file(s) in queue 
                    {isProcessing && ` (${Object.values(uploadProgress).filter(p => p === 'done').length} processed)`}
                  </span>
                  {!isProcessing && (
                    <button
                      type="button"
                      onClick={clearAllFiles}
                      className="text-[10px] text-red-400 hover:text-red-300 font-mono"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                {files.map((file, index) => (
                  <div key={index} className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5">
                    <span className="text-xs text-slate-300 truncate flex-1">{file.name}</span>
                    <div className="flex items-center gap-2">
                      {uploadProgress[file.name] === 'uploading' && (
                        <span className="text-[10px] text-cyan-400 animate-pulse">⏳</span>
                      )}
                      {uploadProgress[file.name] === 'done' && (
                        <span className="text-[10px] text-emerald-400">✅</span>
                      )}
                      {uploadProgress[file.name] === 'failed' && (
                        <span className="text-[10px] text-red-400">❌</span>
                      )}
                      {!isProcessing && !uploadProgress[file.name] && (
                        <button
                          type="button"
                          onClick={() => removeFile(index)}
                          className="text-slate-500 hover:text-red-400 text-xs"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            
            <button 
              type="submit"
              disabled={files.length === 0 || isProcessing}
              className="w-full bg-cyan-500 hover:bg-cyan-400 disabled:bg-slate-800 disabled:text-slate-600 text-slate-950 font-bold py-2.5 px-4 rounded-xl text-xs uppercase tracking-wider font-mono transition-all duration-150 shadow-lg mt-auto"
            >
              {isProcessing 
                ? `⚡ Processing ${Object.values(uploadProgress).filter(p => p === 'done').length}/${files.length}...` 
                : files.length > 0 
                  ? `🚀 Ingest ${files.length} File(s) (Batch: ${BATCH_SIZE})` 
                  : '📥 Add Files First'}
            </button>
          </form>

          <div className="text-[10px] text-slate-500 font-mono bg-slate-950 p-3 rounded-lg border border-slate-900 mt-4 leading-relaxed">
            Method slices structural boundaries, extracts deep language token mappings, and updates comparative topology metrics dynamically.
          </div>
        </div>

        {/* Real-time Processing Logs terminal */}
        <div className="lg:col-span-2 bg-slate-950 border border-slate-850 rounded-xl p-4 flex flex-col min-h-0">
          <div className="flex justify-between items-center mb-2">
            <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
              Pipeline Activity Stream
            </span>
            {logs.length > 0 && (
              <button
                onClick={() => setLogs([])}
                className="text-[9px] text-slate-600 hover:text-slate-400 font-mono"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex-1 bg-slate-900/50 rounded-lg p-4 font-mono text-[11px] text-slate-400 overflow-y-auto space-y-1 border border-slate-900">
            {logs.length === 0 ? (
              <p className="text-slate-600 italic">No stream execution triggered yet. Awaiting payload submission...</p>
            ) : (
              logs.map((log, i) => {
                let colorClass = 'text-slate-400';
                if (log.type === 'success') colorClass = 'text-emerald-400';
                else if (log.type === 'error') colorClass = 'text-red-400';
                else if (log.type === 'warning') colorClass = 'text-yellow-400';
                
                return (
                  <p key={i} className={colorClass}>
                    <span className="text-slate-600">[{log.timestamp}]</span> {log.message}
                  </p>
                );
              })
            )}
          </div>
        </div>

      </div>
    </div>
  );
}