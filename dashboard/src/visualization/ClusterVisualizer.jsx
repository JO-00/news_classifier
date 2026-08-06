import React, { useState, useRef, useEffect } from 'react';

const getSeededOffset = (seed) => {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
};

export default function ClusterVisualizer({ activeTrack, clusters, selectedCluster, onSelectCluster, viewMode = 'global' }) {
  const [hoveredCluster, setHoveredCluster] = useState(null);
  const [clusterOffsets, setClusterOffsets] = useState({});
  const [draggingCluster, setDraggingCluster] = useState(null);
  const [dragStart, setDragStart] = useState(null);
  const [svgDimensions, setSvgDimensions] = useState({ width: 100, height: 100 });
  const svgRef = useRef(null);
  const containerRef = useRef(null);

  const trackThemes = {
    bm25: { 
      active: viewMode === 'global' ? 'fill-cyan-400 stroke-cyan-300' : 'fill-indigo-400 stroke-indigo-300',
      passive: viewMode === 'global' ? 'fill-cyan-500 stroke-cyan-600' : 'fill-indigo-500 stroke-indigo-600' 
    },
    hdbscan: { 
      active: viewMode === 'global' ? 'fill-indigo-400 stroke-indigo-300' : 'fill-purple-400 stroke-purple-300',
      passive: viewMode === 'global' ? 'fill-indigo-500 stroke-indigo-600' : 'fill-purple-500 stroke-purple-600' 
    },
    aggregate: { 
      active: viewMode === 'global' ? 'fill-emerald-400 stroke-emerald-300' : 'fill-pink-400 stroke-pink-300',
      passive: viewMode === 'global' ? 'fill-emerald-500 stroke-emerald-600' : 'fill-pink-500 stroke-pink-600' 
    }
  };

  const currentTheme = trackThemes[activeTrack] || trackThemes.bm25;

  // Update SVG dimensions on resize
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        setSvgDimensions({
          width: rect.width || 100,
          height: rect.height || 100
        });
      }
    };
    
    updateDimensions();
    window.addEventListener('resize', updateDimensions);
    return () => window.removeEventListener('resize', updateDimensions);
  }, []);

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

  // Helper to get SVG viewBox coordinates from mouse event
  const getSVGCoordinates = (e) => {
    const svgElement = svgRef.current;
    if (!svgElement) return null;
    
    try {
      // Use SVG's built-in coordinate mapping
      const rect = svgElement.getBoundingClientRect();
      const pt = svgElement.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      
      // Convert screen coordinates to viewBox coordinates
      const svgP = pt.matrixTransform(svgElement.getScreenCTM().inverse());
      
      return {
        x: Math.max(0, Math.min(100, svgP.x)),
        y: Math.max(0, Math.min(100, svgP.y))
      };
    } catch (err) {
      // Fallback: manual calculation
      const rect = svgElement.getBoundingClientRect();
      const scaleX = 100 / rect.width;
      const scaleY = 100 / rect.height;
      return {
        x: Math.max(0, Math.min(100, (e.clientX - rect.left) * scaleX)),
        y: Math.max(0, Math.min(100, (e.clientY - rect.top) * scaleY))
      };
    }
  };

  // 🖱️ DRAG HANDLERS
  const handleMouseDown = (e, cluster) => {
    e.stopPropagation();
    const coords = getSVGCoordinates(e);
    if (!coords) return;
    
    setDraggingCluster(cluster);
    setDragStart({ 
      x: coords.x, 
      y: coords.y,
      initialOffset: clusterOffsets[cluster.id] || { x: 0, y: 0 }
    });
  };

  const handleMouseMove = (e) => {
    if (!draggingCluster || !dragStart) return;
    
    const coords = getSVGCoordinates(e);
    if (!coords) return;
    
    // Calculate how much the mouse has moved in viewBox coordinates
    const dx = coords.x - dragStart.x;
    const dy = coords.y - dragStart.y;
    
    // Update offset based on initial offset + movement
    setClusterOffsets(prev => ({
      ...prev,
      [draggingCluster.id]: {
        x: dragStart.initialOffset.x + dx,
        y: dragStart.initialOffset.y + dy
      }
    }));
  };

  const handleMouseUp = () => {
    setDraggingCluster(null);
    setDragStart(null);
  };

  const handleMouseLeave = () => {
    if (draggingCluster) {
      setDraggingCluster(null);
      setDragStart(null);
    }
  };

  return (
    <div 
      ref={containerRef}
      className="relative w-full bg-slate-950 rounded-xl border border-slate-800 overflow-hidden flex flex-col"
      style={{ height: '280px' }}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
    >
      
      {/* FLOATING HOVER TOOLTIP */}
      <div className="absolute top-2 left-2 z-10 pointer-events-none min-h-[36px]">
        {hoveredCluster && !draggingCluster ? (
          <div className="bg-slate-900/95 backdrop-blur-md border border-slate-700 px-3 py-1.5 rounded-lg shadow-xl max-w-xs">
            <p className="text-xs font-black text-white truncate">🧩 {hoveredCluster.label || `Cluster #${hoveredCluster.id}`}</p>
          </div>
        ) : draggingCluster ? (
          <div className="bg-slate-900/95 backdrop-blur-md border border-cyan-500 px-3 py-1.5 rounded-lg shadow-xl max-w-xs">
            <p className="text-xs font-black text-cyan-400">🔄 Dragging {draggingCluster.label || `Cluster #${draggingCluster.id}`}</p>
          </div>
        ) : (
          <span className="text-[9px] font-mono uppercase tracking-widest bg-slate-900 border border-slate-800 text-slate-400 px-2 py-1 rounded">
            Spatial Canvas ({activeTrack})
          </span>
        )}
      </div>

      {/* SVG Canvas Workspace */}
      <svg 
        ref={svgRef}
        viewBox="0 0 100 100" 
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full select-none"
        style={{ touchAction: 'none' }}
      >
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

          // Apply drag offset if this cluster is being dragged
          const offset = clusterOffsets[cluster.id] || { x: 0, y: 0 };
          const anchor = { 
            x: finalX + offset.x, 
            y: finalY + offset.y 
          };
          
          const isSelected = selectedCluster?.id === cluster.id;
          const isHovered = hoveredCluster?.id === cluster.id;
          const isDragging = draggingCluster?.id === cluster.id;
          const isDimmed = (selectedCluster || hoveredCluster || draggingCluster) && !isSelected && !isHovered && !isDragging;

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
              className="cursor-grab active:cursor-grabbing"
              onMouseEnter={() => !draggingCluster && setHoveredCluster(cluster)}
              onMouseLeave={() => !draggingCluster && setHoveredCluster(null)}
              onMouseDown={(e) => handleMouseDown(e, cluster)}
              onClick={(e) => {
                // Only trigger click if it wasn't a drag
                if (!draggingCluster) {
                  onSelectCluster(cluster);
                }
              }}
            >
              {/* Larger hit area for easier dragging */}
              <circle cx={anchor.x} cy={anchor.y} r="14" className="fill-transparent stroke-none pointer-events-auto" />

              <circle
                cx={anchor.x}
                cy={anchor.y}
                r="8"
                className={`fill-none stroke-dashed stroke-[0.5] transition-all duration-300 pointer-events-none ${
                  isSelected ? 'stroke-white opacity-100' : 
                  isHovered || isDragging ? 'stroke-slate-200 opacity-90' : 
                  'stroke-cyan-500/80 opacity-100'
                }`}
              />

              {localizedChunks.map((node) => (
                <circle
                  key={node.id}
                  cx={node.x}
                  cy={node.y}
                  r={isSelected ? 2.2 : isHovered || isDragging ? 2.0 : 1.5}
                  fillOpacity={isSelected || isHovered || isDragging ? 1.0 : isDimmed ? 0.2 : 0.8}
                  strokeOpacity={isSelected || isHovered || isDragging ? 1.0 : isDimmed ? 0.1 : 0.6}
                  className={`transition-all duration-150 pointer-events-none ${
                    isSelected ? 'fill-white stroke-white' : 
                    isHovered || isDragging ? 'fill-white stroke-white' : 
                    currentTheme.passive
                  }`}
                />
              ))}
            </g>
          );
        })}
      </svg>

      <div className="text-center text-[8px] text-slate-500 py-1 flex justify-center gap-4 border-t border-slate-800/50 flex-shrink-0">
        <span>📌 Click to select</span>
        <span>🔄 Drag to reposition</span>
      </div>
    </div>
  );
}