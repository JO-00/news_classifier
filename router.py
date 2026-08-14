from fastapi import APIRouter,HTTPException
from data_structures import Entity , Source
from load_cache import queue_service
from load_cache import cache_helpers , cache
from EntityService import load_posts , load
from pydantic import BaseModel
from typing import Optional
import shutil , os
router = APIRouter()

@router.get("/api/v1/visualization/get_queue")
def get_queue(entity : str):
    return cache_helpers.get_queue(resolve_entity(entity))


def resolve_entity(entity: str) -> Entity:
    return entity if isinstance(entity , Entity) else load.get_entity(entity)


class SearchRequest(BaseModel):
    entity : str
    search_item : str

@router.post("/api/v1/visualization/search_posts")
def search_posts(search_request : SearchRequest):
    return load_posts.search_posts(search_request.entity , search_request.search_item)


class ScrollRequest(BaseModel):
    source : Source
    start_offset : Optional[int] = 0

@router.post("/api/v1/visualization/scroll_posts")
def scroll_posts(scroll_request : ScrollRequest):
    return load_posts.get_posts(source = scroll_request.source , start_index=scroll_request.start_offset)




@router.post("/api/v1/control/add_entity")
async def add_entity(entity : Entity):
    if load.entity_exists(entity):
        return {
            "status": "error",
            "code": 409,
            "message": f"Entity '{entity.name if hasattr(entity, 'name') else entity}' already exists"
        }
    load.refresh_entity(entity)
    await cache.load_post_clusters([entity])
    return {
        "status": "success",
        "code": 201,
        "message": f"Entity '{entity.name if hasattr(entity, 'name') else entity}' added successfully"
    }

@router.delete("/api/v1/control/delete_entity")
def delete_entity(entity : str):

    success = load.delete_entity(resolve_entity(entity))

    return {
        "status": "success" if success else "error"
    }

@router.post("/api/v1/control/modify_entity")
def modify_entity(entity : Entity):
    load.refresh_entity(entity)
    return {
            "status": "success",
            "code": 201,
            "message": f"Entity '{entity.name if hasattr(entity, 'name') else entity}' modified successfully"
        }

@router.get("/api/v1/visualization/get_entities")
def get_entities():
    return load.load_entities()



@router.post("/api/v1/control/refresh_entity")
async def refresh_entity(entity: str):
    print(f"[REFRESH] Received entity string: {entity}")
    
    resolved = resolve_entity(entity)
    print(f"[REFRESH] Resolved entity: {resolved}")
    print(f"[REFRESH] Resolved entity type: {type(resolved)}")
    print(f"[REFRESH] Resolved entity sources: {resolved.sources if resolved else 'None'}")
    await cache.load_post_clusters([resolve_entity(entity)])
    
    if resolved is None:
        return {
            "status": "error",
            "message": f"Entity '{entity}' not found"
        }
    
    success = load.refresh_entity(resolved)
    print(f"[REFRESH] Refresh success: {success}")
    
    return {
        "status": "success" if success else "error",
        "message": f"Entity refreshed" if success else f"Failed refreshing"
    }

@router.get("/api/v1/debug/entity_state")
def entity_status(entity: str):
    return cache_helpers.load_entity_state(resolve_entity(entity))

@router.get("/api/v1/visualization/overview_entity")
def entity_overview(entity : str):
    return cache_helpers.load_entity_overview(resolve_entity(entity))

@router.post("/api/v1/entity/recluster/{track_id}")
async def recluster_entity(entity: str, track_id: str):
    """
    Recluster a certain algorithm for a given entity
    """
    assert track_id in ("bm25", "hdbscan", "aggregate"), "track_id must be bm25, hdbscan, or aggregate"
    
    resolved_entity = resolve_entity(entity)
    if not resolved_entity:
        raise HTTPException(status_code=404, detail=f"Entity '{entity}' not found")

    dir_path = f"load_cache/data/{entity}"
    if os.path.exists(dir_path):
        try:
            shutil.rmtree(f"load_cache/data/{entity}")
            print(f"Deleted directory: {dir_path}")
        except OSError as e:
            print(f"Error: {e.filename} - {e.strerror}")
            return {
                "status" : "failed"
            }
    
    # ✅ Pass the entity as a LIST (not the function)
    await cache.load_post_clusters([resolved_entity])
    
    # ✅ Return the reclustered clusters
    clusters = cache_helpers.load_entity_clusters(resolved_entity, track_id)
    
    return {
        "status": "success",
        "message": f"Reclustered {track_id} for entity '{entity}'",
        "track_id": track_id,
        "entity": entity,
        "cluster_count": len(clusters)
    }

