import React, { useState, useEffect } from 'react';

export default function AnalyticsDashboard({ stabilityCurves }) {
  const [curves, setCurves] = useState({
    bm25: [],
    hdbscan: [],
    aggregate: []
  });
  const [loading, setLoading] = useState(false);
  const [hoveredPoint, setHoveredPoint] = useState(null); // { track, index, val, x, y }

useEffect(() => {
  const fetchAllCurves = async () => {
    setLoading(true);
    try {
      const res = await fetch('http://localhost:8000/api/v1/pipeline/metrics/stability');
      if (!res.ok) throw new Error("Metrics server unreadable.");
      const liveCurves = await res.json();
      
      setCurves({
        bm25: liveCurves.bm25 || [],
        hdbscan: liveCurves.hdbscan || [],
        aggregate: liveCurves.aggregate || []
      });
    } catch (err) {
      console.error("Failed to query parallel track parameters", err);
    } finally {
      setLoading(false);
    }
  };

  fetchAllCurves();
}, [stabilityCurves]);

  const tracks = [
    { id: 'bm25', label: 'BM25 Track', stroke: 'stroke-cyan-400', fill: 'fill-cyan-500', glow: 'shadow-cyan-500/10' },
    { id: 'hdbscan', label: 'HDBSCAN Track', stroke: 'stroke-indigo-400', fill: 'fill-indigo-500', glow: 'shadow-indigo-500/10' },
    { id: 'aggregate', label: 'Aggregate Track', stroke: 'stroke-emerald-400', fill: 'fill-emerald-500', glow: 'shadow-emerald-500/10' }
  ];

  // SVG Canvas configuration specs
  const width = 500;
  const height = 220;
  const paddingLeft = 40;
  const paddingRight = 20;
  const paddingTop = 20;
  const paddingBottom = 30;

  const graphWidth = width - paddingLeft - paddingRight;
  const graphHeight = height - paddingTop - paddingBottom;

  // Mathematical Projection Engine
  const generatePath = (dataPoints) => {
    if (!dataPoints || dataPoints.length < 2) return '';
    return dataPoints
      .map((val, idx) => {
        const x = paddingLeft + (idx / (dataPoints.length - 1)) * graphWidth;
        // Flip coordinate space: 0.0 is at the bottom, 1.0 is at the top
        const y = (height - paddingBottom) - val * graphHeight;
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`;
      })
      .join(' ');
  };

  return (
    <div className="flex flex-col h-full space-y-6">
      
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-xl font-bold text-white">📊 Algorithm Stability Space</h2>
          <p className="text-sm text-slate-400">
            Comparing consistency similarity profiles ($y \in [0.0, 1.0]$) across processing run iterations ($X$).
          </p>
        </div>
        {loading && (
          <span className="text-xs text-cyan-400 font-mono animate-pulse bg-cyan-950/30 border border-cyan-900 px-2.5 py-1 rounded">
            ⚡ Syncing Coordinates...
          </span>
        )}
      </div>

      {/* Legend & Stat Toggles */}
      <div className="flex flex-wrap gap-4 bg-slate-950 p-3.5 rounded-xl border border-slate-800">
        {tracks.map((t) => {
          const dataset = curves[t.id] || [];
          const currentVal = dataset[dataset.length - 1] || 0;
          return (
            <div key={t.id} className="flex items-center gap-3 bg-slate-900/40 px-3 py-1.5 rounded-lg border border-slate-800/60">
              <span className={`w-2.5 h-2.5 rounded-full ${t.fill}`} />
              <div className="text-left">
                <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400">{t.label}</p>
                <p className="text-xs font-bold text-white">{(currentVal * 100).toFixed(1)}% Current</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Responsive SVG 2D Line Curve Canvas */}
      <div className="flex-1 bg-slate-950 rounded-xl border border-slate-800 p-6 flex flex-col justify-between relative min-h-[260px]">
        
        {/* Floating Value Inspector (on point hover) */}
        {hoveredPoint && (
          <div 
            className="absolute bg-slate-900/90 border border-slate-700 px-2.5 py-1.5 rounded-md shadow-lg pointer-events-none text-xs font-mono z-20 animate-fadeIn"
            style={{ 
              left: `${(hoveredPoint.x / width) * 100}%`, 
              top: `${(hoveredPoint.y / height) * 100 - 15}%`,
              transform: 'translate(-50%, -100%)'
            }}
          >
            <p className="text-slate-400 uppercase text-[9px] font-bold tracking-wider">{hoveredPoint.track}</p>
            <p className="text-white">Run #{hoveredPoint.index + 1}: <span className="text-cyan-400">{(hoveredPoint.val * 100).toFixed(1)}%</span></p>
          </div>
        )}

        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full select-none overflow-visible">
          
          {/* Y-AXIS HORIZONTAL GRID LINES & LABELS (from 0% to 100%) */}
          {[0, 0.25, 0.5, 0.75, 1.0].map((tick) => {
            const yCoord = (height - paddingBottom) - tick * graphHeight;
            return (
              <g key={tick} className="opacity-40">
                <line 
                  x1={paddingLeft} 
                  y1={yCoord} 
                  x2={width - paddingRight} 
                  y2={yCoord} 
                  className="stroke-slate-800 stroke-[0.5] stroke-dashed"
                />
                <text 
                  x={paddingLeft - 8} 
                  y={yCoord + 3} 
                  className="fill-slate-500 font-mono text-[9px] text-right" 
                  textAnchor="end"
                >
                  {`${(tick * 100).toFixed(0)}%`}
                </text>
              </g>
            );
          })}

          {/* X-AXIS ITERATION LABELS */}
          {Array.from({ length: Math.max(curves.bm25.length, 5) }).map((_, idx) => {
            const xCoord = paddingLeft + (idx / (Math.max(curves.bm25.length, 5) - 1)) * graphWidth;
            return (
              <text
                key={idx}
                x={xCoord}
                y={height - paddingBottom + 15}
                className="fill-slate-500 font-mono text-[9px]"
                textAnchor="middle"
              >
                R{idx + 1}
              </text>
            );
          })}

          {/* THE 2D LINE PLOTS */}
          {tracks.map((t) => {
            const dataPoints = curves[t.id] || [];
            return (
              <g key={t.id}>
                {/* Curve Line Path */}
                <path
                  d={generatePath(dataPoints)}
                  fill="none"
                  className={`${t.stroke} stroke-[1.8] transition-all duration-500 ease-in-out`}
                />

                {/* Micro Node Handles for interactive hovering */}
                {dataPoints.map((val, idx) => {
                  const cx = paddingLeft + (idx / (dataPoints.length - 1)) * graphWidth;
                  const cy = (height - paddingBottom) - val * graphHeight;
                  const isHovered = hoveredPoint?.track === t.id && hoveredPoint?.index === idx;

                  return (
                    <circle
                      key={idx}
                      cx={cx}
                      cy={cy}
                      r={isHovered ? 4 : 2}
                      className={`transition-all duration-150 cursor-pointer ${t.fill} ${
                        isHovered ? 'stroke-white stroke-[1.5]' : 'stroke-slate-950 stroke-[0.5]'
                      }`}
                      onMouseEnter={() => setHoveredPoint({ track: t.id, index: idx, val, x: cx, y: cy })}
                      onMouseLeave={() => setHoveredPoint(null)}
                    />
                  );
                })}
              </g>
            );
          })}
        </svg>

        {/* Footer info */}
        <div className="text-center text-[9px] text-slate-500">
          💡 Hover over coordinate handle points to inspect precise mathematical iteration scores
        </div>
      </div>
    </div>
  );
}