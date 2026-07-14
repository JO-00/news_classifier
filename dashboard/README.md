```text
my-chunking-dashboard/
├── node_modules/
├── public/
│   └── data/                 # Optional: Place to dump static mock JSON files representing pipeline runs
│
├── src/
│   ├── assets/               # Static icons, logos, and global SVGs
│   │
│   ├── components/           # REUSABLE UI ELEMENTS (Used across multiple views)
│   │   ├── Sidebar.jsx       # Global navigation (Dashboard, Raw Articles, Analytics)
│   │   ├── MetricsCard.jsx   # Small cards displaying KPI stats (e.g., "Active Topics", "Stability Score")
│   │   └── TooltipPortal.jsx # The engine behind your advanced hover metadata popup
│   │
│   ├── features/             # PAGE-LEVEL LAYOUTS (The core "Views" of your application)
│   │   │
│   │   ├── ArticleManager/   # View 1: Where you dump and inspect raw articles/chunks
│   │   │   ├── ArticleUploader.jsx
│   │   │   └── ChunkViewer.jsx
│   │   │
│   │   ├── TopicExplorer/    # View 2: The Main Interactive Workspace
│   │   │   ├── DashboardLayout.jsx # Coordinates the split panels (Left: Lists, Right: Visualization)
│   │   │   ├── ClusterInspector.jsx # Detailed panel showing global entities of a selected cluster
│   │   │   └── TrackToggle.jsx    # Switcher between BM25, HDBSCAN, and Aggregate Cluster views
│   │   │
│   │   └── TemporalAnalytics/# View 3: Time-series analysis (The Curves)
│   │       ├── AnalyticsDashboard.jsx
│   │       └── StabilityChart.jsx  # Renders the 3 topic stability curves over pipeline run intervals
│   │
│   ├── visualization/        # INTERACTIVE 2D MATH GRAPHICS
│   │   ├── BM25Network.jsx   # Renders the physical similarity graph with node pruning
│   │   ├── HdbscanScatter.jsx# Renders the semantic density clusters
│   │   └── AggregateMap.jsx  # Renders the cross-method aggregate visual clusters
│   │
│   ├── hooks/                # LOGIC & STATE COORDINATORS
│   │   └── usePipeline.js    # Hardcoded/Mock pipeline state (clusters, metadata, curves)
│   │
│   ├── utils/                # HELPERS & FORMULAS
│   │   └── mathHelpers.js    # Client-side math (like calculating min_cluster_size)
│   │
│   ├── App.jsx               # The Orchestrator (Routes user between Article, Explorer, and Analytics views)
│   ├── index.css             # Tailwind imports (kept under 5 lines)
│   └── main.jsx              # Mount point
│
├── package.json
└── vite.config.js
```