from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from data_structures import *
from typing import List
from pathlib import Path
from load_cache import cache
import main_helpers,spacy,asyncio
from router import router , resolve_entity
import load_cache.cache_helpers as cache_helpers
from EntityService import load
from multiprocessing import Process

nlp = None

app = FastAPI(title="Semantic Vector Pipeline API")
app.include_router(router)
# 🔌 Enable CORS so your React frontend (port 5173 / 3000) can talk to your API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # In production, replace with your frontend's domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


clustered_files = {
    "bm25": [],
    "hdbscan": [],
    "aggregate": []
}
clustered_posts = []
@app.on_event("startup")
async def startup():
    global clustered_files,clustered_posts,nlp

    hdbscan_clusters, bow_clusters, agg_clusters = (
        await cache.load_file_clusters(defined=False)
    )
    clustered_files = {
        "bm25": bow_clusters,
        "hdbscan": hdbscan_clusters,
        "aggregate": agg_clusters
    }
    clustered_posts = await cache.load_post_clusters([])
    await asyncio.sleep(0)
    try:
        nlp = spacy.load("en_core_web_lg")
    except OSError:
        print("📥 Model not found, downloading...")
        spacy.cli.download("en_core_web_lg")
        nlp = spacy.load("en_core_web_lg")




@app.post("/api/v1/pipeline/ingest")
async def ingest_document(files: List[UploadFile] = File(...)):
    """
    Ingest multiple documents in a single request.
    """
    global clustered_files
    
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
    if max(len(file) for file in clustered_files.values()) == 0:
        hdbscan_clusters, bow_clusters, agg_clusters = await cache.load_file_clusters(defined=False)
    else:
        hdbscan_clusters, bow_clusters, agg_clusters = await cache.load_file_clusters(
            defined=True,
            HDBSCAN=clustered_files["hdbscan"],
            BOW=clustered_files["bm25"],
            AGG=clustered_files["aggregate"]
        )
    
    clustered_files["bm25"] = bow_clusters
    clustered_files["hdbscan"] = hdbscan_clusters
    clustered_files["aggregate"] = agg_clusters
    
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
    global clustered_files
    
    """
    Retrieves high-level cluster aggregates for a specific clustering track (bm25 | hdbscan | aggregate).
    """
    if track_id not in clustered_files:
        raise HTTPException(status_code=404, detail="Track ID not found in pipeline space.")
    
    return clustered_files[track_id]

@app.get("/api/v1/pipeline/metrics/stability")
async def get_stability_curves(entity : str):
    """
    Retrieves the 2D Coordinate List for the stability graph curves.
    """
    return main_helpers.get_stability_curve(resolve_entity(entity))

@app.get("/api/v1/entity/pipeline/tracks/{track_id}")
def get_entity_clusters(entity: str, track_id: str):
    """
    Get entity-specific clusters for a given track (bm25, hdbscan, aggregate)
    """
    assert track_id in ("bm25", "hdbscan", "aggregate")
    resolved_entity = resolve_entity(entity)
    return cache_helpers.load_entity_clusters(resolved_entity, track_id)

@app.get("/api/v1/entity/pipeline/overview")
def get_entity_pipeline_overview(entity: str):
    """
    Get full pipeline overview for an entity including all cluster types
    """
    resolved_entity = resolve_entity(entity)
    return cache_helpers.load_entity_pipeline_overview(resolved_entity)

@app.post("/api/v1/control/scrape/{source_type}")
def scrape_source(source_type: str):
    """
    Scrape all entities of a given source type.
    """
    try:
        result = load.check_on_entities(source_type)
        return {
            "status": "success",
            "source_type": source_type,
            "profiles_scraped": result.get("profiles_scraped", []),
            "articles_found": result.get("articles_found", 0)
        }
    except Exception as e:
        return {
            "status": "error",
            "message": str(e)
        }
@app.get("/health")
def health_check():
    return {"status": "ok"}