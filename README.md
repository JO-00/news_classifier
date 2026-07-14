# News Knowledge Synthesis

modular news analysis pipeline that auto discovers topics across a collection of articles by combining semantic and contextual clustering

**2 independent strategies:**

- Semantic clustering using sentence embeddings and HDBSCAN
- Contextual clustering using a BM25 similarity graph

The results of both approaches are then fused through a weighted bipartite graph then we detect clusters in that graph and feed them to an LLM for labeling (qwen3:0.6B intentionaly chosen to be small)

So its a complete pipeline where each stage is replaceable and independent



# Pipeline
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


# Features


**Chunking Strategy**


Articles are first divided into semantic bounded chunks (we try to divide them into paragraphs cuz of the low entropy nature of news articles)

**Core Corpus Selection**

Not every extracted chunk is equally informative.

To reduce noise before clustering, we only select the closest to the whole article embedding to reduce computation and capture core meaning



**Semantic Clustering**

Semantic clustering HDBSCAN is performed using sentence embeddings generated from each selected chunk.

The minimum cluster size is estimated dynamically according to the corpus size.

$$
\text{min\_cluster\_size} = \left\lfloor \frac{\sqrt{n_{\text{chunks}}}}{2} + \log_2(n_{\text{articles}}) \right\rfloor
$$
But we make sure it doesn't surpass 10% of chunk count nor go below 2 chunks


This heuristic allows to adapt to datasets of any size (its flexible)



**contextual Clustering**

BM25 used

Each chunk is converted into a document composed only of meaningful named entities extracted through NER to reduce lexical noise !

> Then for every pair of chunks we compare their BM25 score, this results in a weighted similaritygraph where weights are the node edges
> We make sure to eliminate the edges below the 85% percentile to avoid noise



**Consensus Clustering**

We get
$$
Semantic = \{S1, S2, ... , Sn\}
$$$$
Contextual = \{C1, C2, ... , Ck\}
$$
> where the Si and Cj are clusters of chunks

Then we combine both sets with a bipartite graph (left = semantic(Si) , right = contextual (Cj))

Then we compute edge weights between the macro nodes using jaccard similarity:
$$
J(A,B) = |A ∩ B| / |A ∪ B|
$$
> A = semantic cluster , B = contextual cluster
> note that we eliminate edges below 75% percentile (noise)



**Community Detection**

We partition the resulting bipartite graph using Louvain community detection algorithm where the chunks contained in all clusters belonging to the same community are merged together to form the final topic clusters.



**Topic Labeling**

Each consensus cluster is automatically assigned a human-readable label summarizing its overall topic.

These labels are later used during downstream synthesis and retrieval tasks.




# Technologies

- Python
- NetworkX
- HDBSCAN
- Sentence Transformers
- BM25Okapi
- NumPy
- SciPy
- spaCy
- Louvain Community Detection


## Project Structure :

```text
.
├── articles/  
|
├── chunk_extractor/      <- exposes fetch_chunks()
|   ├── chunk_slice.py
|   └── fetch_articles/
|       ├── db_api.py
|       └── file_loader.py
|
├── load_cache/         <- exposes load_clusters(refresh : bool) from cache
|   ├── cache.py
|   └── *.pkl files
|
├── contextual/
|   └── clustering/
|       └── bow_cluster.py
|
├── semantic/
|   |
|   ├── chunks/
|   |   ├── chunk_relevance.py
|   |   └── embedding_model.py
|   |
|   └── clustering/
|       └── hdb_cluster.py
|
├── Synthesize/
|   ├── extract_clusters.py
|   ├── topic_labeling.py
|   └── BipartiteGraph/
|       ├── bipartite_graph.py
|       └── helper.py
|
├── articles.db
├── config.json
├── data_structures.py
├── main.py
├── tools.py
└── README.md

```


### How to run
```bash
cd news/
uvicorn server:app --reload --port 8000
```
go to another terminal
```bash
cd dashboard
npm install
npm run dev
```
then go to `http://localhost:5173/`