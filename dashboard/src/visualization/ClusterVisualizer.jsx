import React, { useState } from 'react';

const getSeededOffset = (seed) => {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
};

export default function ClusterVisualizer({ activeTrack, clusters, selectedCluster, onSelectCluster }) {
  const [hoveredCluster, setHoveredCluster] = useState(null);

  const trackThemes = {
    bm25: { active: 'fill-cyan-400 stroke-cyan-300', passive: 'fill-cyan-500 stroke-cyan-600' },
    hdbscan: { active: 'fill-indigo-400 stroke-indigo-300', passive: 'fill-indigo-500 stroke-indigo-600' },
    aggregate: { active: 'fill-emerald-400 stroke-emerald-300', passive: 'fill-emerald-500 stroke-emerald-600' }
  };

  const currentTheme = trackThemes[activeTrack] || trackThemes.bm25;

  // 🧮 STEP 1: READ BOUNDS AND MAP DATA IN REAL-TIME
  const extractedPoints = clusters.map((cluster) => {
    const rawX = cluster.chunks?.[0]?.position?.[0] ?? null;
    const rawY = cluster.chunks?.[0]?.position?.[1] ?? null;
    return { id: cluster.id, x: rawX, y: rawY, rawCluster: cluster };
  }).filter(pt => pt.x !== null && pt.y !== null && !isNaN(pt.x) && !isNaN(pt.y));

  // Determine dynamic ranges from your backend logs
  const xValues = extractedPoints.map(p => p.x);
  const yValues = extractedPoints.map(p => p.y);
  
  const minX = xValues.length ? Math.min(...xValues) : 0;
  const maxX = xValues.length ? Math.max(...xValues) : 100;
  const minY = yValues.length ? Math.min(...yValues) : 0;
  const maxY = yValues.length ? Math.max(...yValues) : 100;

  const xSpan = maxX - minX || 1;
  const ySpan = maxY - minY || 1;

  return (
    <div className="relative w-full h-80 bg-slate-950 rounded-xl border border-slate-800 p-4 overflow-hidden flex flex-col justify-between flex-shrink-0">
      
      {/* FLOATING HOVER TOOLTIP */}
      <div className="absolute top-3 left-3 z-10 pointer-events-none min-h-[42px]">
        {hoveredCluster ? (
          <div className="bg-slate-900/95 backdrop-blur-md border border-slate-700 px-3 py-1.5 rounded-lg shadow-xl max-w-xs">
            <p className="text-xs font-black text-white truncate">🧩 {hoveredCluster.label || `Cluster #${hoveredCluster.id}`}</p>
          </div>
        ) : (
          <span className="text-[10px] font-mono uppercase tracking-widest bg-slate-900 border border-slate-800 text-slate-400 px-2 py-1 rounded">
            Normalized Spatial Canvas ({activeTrack})
          </span>
        )}
      </div>

      {/* SVG Canvas Workspace */}
      <svg viewBox="0 0 100 100" className="w-full h-full max-h-60 mt-6 select-none overflow-visible">
        {clusters.map((cluster, cIdx) => {
          // 🧠 STEP 2: APPLY FORMULA MATRIX CONSTRAINTS
          const match = extractedPoints.find(p => p.id === cluster.id);
          let finalX = 50;
          let finalY = 50;

          if (match) {
            // Squeezes coordinates linearly into a 15-85 grid canvas space safely
            finalX = 15 + ((match.x - minX) / xSpan) * 70;
            finalY = 15 + ((match.y - minY) / ySpan) * 70;
          } else {
            // Circular fallbacks if entirely unmapped
            const angle = (cIdx / (clusters.length || 1)) * 2 * Math.PI;
            finalX = 50 + Math.cos(angle) * 30;
            finalY = 50 + Math.sin(angle) * 30;
          }

          const anchor = { x: finalX, y: finalY };
          const isSelected = selectedCluster?.id === cluster.id;
          const isHovered = hoveredCluster?.id === cluster.id;
          const isDimmed = (selectedCluster || hoveredCluster) && !isSelected && !isHovered;

          const actualChunkCount = cluster.chunks ? cluster.chunks.length : 0;
          const visibleDotsCount = Math.max(4, Math.min(actualChunkCount, 12));

          const localizedChunks = Array.from({ length: visibleDotsCount }).map((_, idx) => {
            const seedX = cluster.id * 13 + idx;
            const seedY = cluster.id * 37 + idx;
            return {
              id: `pt-${cluster.id}-${idx}`,
              x: anchor.x + (getSeededOffset(seedX) * 10 - 5),
              y: anchor.y + (getSeededOffset(seedY) * 10 - 5)
            };
          });

          return (
            <g
              key={cluster.id}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredCluster(cluster)}
              onMouseLeave={() => setHoveredCluster(null)}
              onClick={() => onSelectCluster(cluster)}
            >
              <circle cx={anchor.x} cy={anchor.y} r="10" className="fill-transparent stroke-none pointer-events-auto" />

              <circle
                cx={anchor.x}
                cy={anchor.y}
                r="8"
                className={`fill-none stroke-dashed stroke-[0.5] transition-all duration-300 pointer-events-none ${
                  isSelected ? 'stroke-white opacity-100' : isHovered ? 'stroke-slate-200 opacity-90' : 'stroke-cyan-500/80 opacity-100'
                }`}
              />

              {localizedChunks.map((node) => (
                <circle
                  key={node.id}
                  cx={node.x}
                  cy={node.y}
                  r={isSelected ? 2.2 : isHovered ? 1.8 : 1.5}
                  fillOpacity={isSelected || isHovered ? 1.0 : isDimmed ? 0.2 : 0.8}
                  strokeOpacity={isSelected || isHovered ? 1.0 : isDimmed ? 0.1 : 0.6}
                  className={`transition-all duration-150 pointer-events-none ${
                    isSelected ? 'fill-white stroke-white' : isHovered ? 'fill-white stroke-white' : currentTheme.passive
                  }`}
                />
              ))}
            </g>
          );
        })}
      </svg>

      <div className="text-center text-[9px] text-slate-500 mt-1">
        📌 Click a spatial cloud to select and deep inspect
      </div>
    </div>
  );
}