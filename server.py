from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from data_structures import Chunk, Cluster
from typing import List
import random
from pathlib import Path
from load_cache import cache

app = FastAPI(title="Semantic Vector Pipeline API")

# 🔌 Enable CORS so your React frontend (port 5173 / 3000) can talk to your API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, replace with your frontend's domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
hdbscan_clusters, bow_clusters , agg_clusters = cache.load_clusters(defined = False)
def visualize_clusters(hdbscan_clusters, bow_clusters , agg_clusters):

    def visualize(cluster : Cluster, algorithm : str):
        print(f"\n===============\n{algorithm} CLUSTERS\n===============\n")
        for cluster in hdbscan_clusters:
            print(f"cluster_id = {cluster.id}\nlabel = {cluster.label}\nentity_profile = {cluster.entity_profile}\nchange_ratio = {cluster.change_ratio}")
            for chunk in cluster.chunks:
                print(f"this belongs to article {chunk.article_id}")
                print(chunk.chunk_text[:300])
    
    visualize(hdbscan_clusters , "HDBSCAN")
    visualize(bow_clusters , "BOW")
    visualize(agg_clusters , "AGG")



visualize_clusters(hdbscan_clusters, bow_clusters , agg_clusters)




cluster_storage = {
    "bm25" : bow_clusters,
    "hdbscan" : hdbscan_clusters,
    "aggregate" : agg_clusters
}



stability_metrics_store = {
    "bm25": [0.35, 0.48, 0.62, 0.71, 0.78, 0.82, 0.85, 0.89],
    "hdbscan": [0.20, 0.38, 0.45, 0.58, 0.69, 0.72, 0.81, 0.84],
    "aggregate": [0.8, 0.55, 0.68, 0.76, 0.82, 0.88, 0.91, 0.94]
}



@app.post("/api/v1/pipeline/ingest")
async def ingest_document(file: UploadFile = File(...)):
    
    # Ingests a document, runs chunking/embeddings, assigns to clusters, and updates database.
    global hdbscan_clusters, bow_clusters, agg_clusters
    global cluster_storage
    if not file.filename.endswith(('.txt', '.pdf')):
        raise HTTPException(status_code=400, detail="Invalid file format. Please upload a .txt or .pdf file.")
    
    contents = await file.read()
    
    articles_dir = Path("articles")
    articles_dir.mkdir(exist_ok=True)
    
    # Save the file
    file_path = articles_dir / file.filename
    with open(file_path, "wb") as f:
        f.write(contents)
    print("INSIDE INGEST")
    visualize_clusters(hdbscan_clusters,bow_clusters , agg_clusters)
    if len(hdbscan_clusters) == 0 :
        hdbscan_clusters, bow_clusters , agg_clusters = cache.load_clusters(defined = False)
    else:
        hdbscan_clusters, bow_clusters , agg_clusters = cache.load_clusters(
            defined = True,
            HDBSCAN = hdbscan_clusters,
            BOW = bow_clusters ,
            AGG = agg_clusters
        )
    cluster_storage["bm25"] = bow_clusters
    cluster_storage["hdbscan"] = hdbscan_clusters
    cluster_storage["aggregate"] = agg_clusters
    print("CLUSTER STORAGE")
    visualize_clusters(*cluster_storage.values())
    return {
        "status": "success",
        "message": f"Successfully ingested '{file.filename}'. Saved to articles/ directory. Generated semantic vectors & re-clustered.",
        "ingested_chunks_count": 1,
        "affected_clusters": [101],
        "saved_path": str(file_path)
    }

@app.get("/api/v1/pipeline/tracks/{track_id}", response_model=List[Cluster])
async def get_clusters_by_track(track_id: str):
    global cluster_storage
    print("CLUSTER STORAGE")
    visualize_clusters(*cluster_storage.values())
    """
    Retrieves high-level cluster aggregates for a specific clustering track (bm25 | hdbscan | aggregate).
    """
    if track_id not in cluster_storage:
        raise HTTPException(status_code=404, detail="Track ID not found in pipeline space.")
    
    return cluster_storage[track_id]


@app.get("/api/v1/pipeline/metrics/stability")
async def get_stability_curves():
    """
    Retrieves the 2D Coordinate List for the stability graph curves.
    """
    return stability_metrics_store