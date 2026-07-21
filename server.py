from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from data_structures import Chunk, Cluster
from typing import List
from pathlib import Path
from load_cache import cache
import main_helpers,spacy

try:
    nlp = spacy.load("en_core_web_lg")
except OSError:
    print("📥 Model not found, downloading...")
    spacy.cli.download("en_core_web_lg")
    nlp = spacy.load("en_core_web_lg")

app = FastAPI(title="Semantic Vector Pipeline API")

# 🔌 Enable CORS so your React frontend (port 5173 / 3000) can talk to your API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, replace with your frontend's domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)



hdbscan_clusters, bow_clusters, agg_clusters = cache.load_clusters(defined=False)


cluster_storage = {
    "bm25": bow_clusters,
    "hdbscan": hdbscan_clusters,
    "aggregate": agg_clusters
}



@app.post("/api/v1/pipeline/ingest")
async def ingest_document(files: List[UploadFile] = File(...)):
    """
    Ingest multiple documents in a single request.
    """
    global hdbscan_clusters, bow_clusters, agg_clusters
    global cluster_storage
    
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")
    
    # Validate all files first
    for file in files:
        if not file.filename.endswith(('.txt', '.pdf')):
            raise HTTPException(status_code=400, detail=f"Invalid format: {file.filename}. Please upload .txt or .pdf files.")
    
    articles_dir = Path("articles")
    articles_dir.mkdir(exist_ok=True)
    
    saved_files = []
    
    # 1. SAVE ALL FILES FIRST (no reclustering yet)
    for file in files:
        contents = await file.read()
        file_path = articles_dir / file.filename
        with open(file_path, "wb") as f:
            f.write(contents)
        saved_files.append({
            "filename": file.filename,
            "path": str(file_path)
        })
    
    # 2. NOW RECLUSTER ONCE with all new files
    if len(hdbscan_clusters) == 0:
        hdbscan_clusters, bow_clusters, agg_clusters = cache.load_clusters(defined=False)
    else:
        hdbscan_clusters, bow_clusters, agg_clusters = cache.load_clusters(
            defined=True,
            HDBSCAN=hdbscan_clusters,
            BOW=bow_clusters,
            AGG=agg_clusters
        )
    
    cluster_storage["bm25"] = bow_clusters
    cluster_storage["hdbscan"] = hdbscan_clusters
    cluster_storage["aggregate"] = agg_clusters
    
    return {
        "status": "success",
        "message": f"Successfully ingested {len(files)} file(s).",
        "files": saved_files,
        "total_files": len(files),
        "cluster_stats": {
            "hdbscan": len(hdbscan_clusters),
            "bow": len(bow_clusters),
            "aggregate": len(agg_clusters)
        }
    }

@app.get("/api/v1/pipeline/tracks/{track_id}", response_model=List[Cluster])
async def get_clusters_by_track(track_id: str):
    global cluster_storage
    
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
    return main_helpers.get_stability_curve()