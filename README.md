# Intelligent News Clustering Pipeline

## Overview

This project explores the design of a continuously evolving news intelligence system capable of organizing, updating, and restructuring knowledge as new information appears.

Unlike traditional clustering pipelines that operate on a fixed dataset, this system treats the news ecosystem as a constantly changing environment. New articles are continuously introduced, evaluated, and integrated into the existing knowledge structure, allowing the system to evolve over time rather than remaining a static database.

The objective is to maintain a balance between preserving existing knowledge organization and adapting to new information when the current structure is no longer representative.

---

# Core Concepts

## Continuous Knowledge Evolution

Every incoming article becomes part of an evolving knowledge base.

Before processing new information, the system tracks previously seen articles using content hashes, ensuring that identical articles are detected and preventing unnecessary duplicate processing or repeated clustering operations.

When new articles arrive, their information is integrated into the current structure through an incremental process. The system evaluates whether existing clusters can absorb the new information or whether a larger reorganization is required.

The complete integration strategy and reclustering decision process are described in:

**Technical Report 2 — Incremental Knowledge Integration and Reclustering**

---

# Multi-Perspective Clustering

Understanding news requires multiple views of similarity. Two articles may be related because they discuss the same entities and concepts, or because their semantic meaning is close even when their vocabulary differs.

To capture these complementary relationships, the pipeline combines two different clustering approaches:

```text
                Raw Articles
                    │
                    ▼
                Chunk Extraction
                    │
                    ▼
            Core Corpus Selection
                    │
      ┌───────────────────────┐
      ▼                       ▼
Semantic Clustering      Contextual Clustering
(HDBSCAN)                (BM25 Graph)
      │                       │
      └──────────────┬────────┘
                     ▼
          Bipartite Consensus Graph 
        (jaccard score as weights for edges)
                     ▼
           Louvain Community Detection
                     ▼
               Consensus Clusters
                     ▼
              Automatic Topic Labels
```



### Contextual Similarity

A lexical and entity-aware approach based on a Bag-of-Words representation using BM25.

This perspective focuses on:
- important terms,
- shared vocabulary,
- named entities,
- explicit contextual relationships between articles.

### Semantic Similarity

An embedding-based approach that captures deeper relationships between articles beyond exact word matching.

This perspective focuses on:
- meaning,
- conceptual similarity,
- hidden relationships between different formulations of information.

The outputs of these approaches are then combined through an aggregation mechanism to produce a richer representation of the information landscape.

The complete clustering architecture, mathematical reasoning, and aggregation strategy are explained in:

[Read Technical Report 1 — Initial Clustering Architecture](reports/technical_report_1.pdf)

---

# Cluster Evolution Monitoring

Because the system continuously changes, measuring only the final clustering result is not enough.

After every major restructuring, the pipeline evaluates how the new organization relates to the previous one.

A similarity score is computed between old and new clustering states, and the evolution of this score is tracked over time through an evolution curve.

This allows the system to monitor:
- clustering stability,
- structural changes,
- knowledge evolution patterns.

[Read Technical Report 2 — Initial Clustering Architecture](reports/technical_report_2.pdf)

---

# System Vision

The main idea behind this project is to move from static clustering toward evolving knowledge organization.

Instead of periodically rebuilding a database from scratch, the system continuously observes incoming information, adapts its structure, and measures how its understanding of the news landscape changes over time.

This approach transforms clustering from a one-time preprocessing step into a dynamic learning process.

---

# Technical Documentation

For deeper explanations:

- **Technical Report 1 — Multi-Algorithm News Clustering Architecture**
  - Contextual clustering using BM25
  - Semantic clustering using embeddings
  - Cluster aggregation strategy
  - Mathematical foundations of the clustering pipeline

- **Technical Report 2 — Incremental Knowledge Integration and Reclustering**
  - New article integration
  - Cluster assignment strategy
  - Uncertainty handling
  - Reclustering triggers
  - Evolution measurement


---
### Project Structure

```text
.
├── articles/ -> Raw news articles ingested by the system.
│
├── chunk_extractor/
│   ├── chunk_slice.py
│   │   └── Splits articles into meaningful chunks.
│   │
│   └── fetch_articles/
│       ├── dp_api.py
│       │   └── Retrieves articles from external sources.
│       │
│       └── file_loader.py
│           └── Handles local article loading.
│
├── contextual/
│   └── clustering/
│       └── bow_cluster.py
│           └── Contextual clustering using BM25/BOW similarity.
│
├── semantic/
│   ├── chunks/
│   │   ├── chunk_relevance.py
│   │   │   └── Selects relevant chunks based on semantic importance.
│   │   │
│   │   └── embedding_model.py
│   │       └── Generates vector representations of chunks.
│   │
│   └── clustering/
│       └── hdb_cluster.py
│           └── Semantic clustering using embeddings and HDBSCAN.
│
├── Introduce_chunks/
│   ├── metrics.py
│   │   └── Similarity and evaluation metrics.
│   │
│   └── new_chunks.py
│       └── Handles integration of newly ingested chunks into existing
│           knowledge clusters.
│
├── Synthesize/
│   ├── BipartiteGraph/
│   │   ├── bipartite_graph.py
│   │   │   └── Builds the graph connecting different clustering approaches.
│   │   │
│   │   └── helper.py
│   │       └── Utility functions for graph processing.
│   │
│   ├── extract_clusters.py
│   │   └── Extracts final aggregated clusters.
│   │
│   └── topic_labeling.py
│       └── Generates human-readable cluster labels.
│
├── load_cache/
│   ├── cache.py
│   │   └── Main cache management and cluster persistence logic.
│   │
│   ├── cache_helpers.py
│   │   └── Helper functions for cache operations and full reclustering.
│   │
│   ├── queue_service.py
│   │   └── Manages uncertain chunks waiting for future reclustering.
│   │
│   ├── *.pkl files
│   │   └── Persisted clustering states.
│   │
│   └── stability_metrics_store.pkl
│       └── Stores clustering evolution metrics.
│
├── dashboard/
│   └── User interface and visualization components built with React
│
├── reports/
│   └── Technical reports describing the clustering architecture
│       and incremental reclustering strategy.
│
├── recluster_cron.py -> Periodic full reclustering scheduler
│
├── server.py -> FastAPI server exposing ingestion and clustering APIs
├── data_structures.py -> Core project data models (Article, Chunk, Cluster).
├── main_helpers.py -> Shared utilities and visualization helpers
└── config.json -> Global configuration parameters
```

**How to run?**
Linux/MacOS
```bash
make help
make setup
make run
```
then go to `http://localhost:5173`
as for windows:
```powershell
windows_setup/setup.bat
windows_setup/run.bat
```