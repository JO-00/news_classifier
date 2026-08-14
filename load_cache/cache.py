import pickle, os,asyncio
from ChunkingService.Introduce_chunks import new_chunks
from load_cache import cache_helpers, queue_service
from load_cache import saving
from ChunkingService.chunk_extractor import fetch_posts
from data_structures import Entity , Source
import EntityService.load as load



HDBSCAN_CACHE_FILE = "load_cache/clustered_files/HDBSCAN_clusters.pkl"
BOW_CACHE_FILE = "load_cache/clustered_files/BOW_clusters.pkl"
AGG_CACHE_FILE ="load_cache/clustered_files/AGG_clusters.pkl"




#EXPOSED API
async def load_file_clusters(defined: bool = False, **kwargs):
    """
    Load or update clusters with new chunks.
    
    Args:
        defined (bool): If True, use provided clusters from kwargs
        **kwargs: Should contain 'HDBSCAN', 'BOW', and 'AGG' cluster objects
    """
    if defined:
        hdbscan_clusters = kwargs.get('HDBSCAN')
        bow_clusters = kwargs.get('BOW')
        agg_clusters = kwargs.get('AGG')
        
        # Get updated clusters from guide_new_chunks
        updated_clusters = await new_chunks.guide_new_chunks(
            await cache_helpers.get_bucket_of_chunks(),
            entity=None,
            HDBSCAN=hdbscan_clusters,
            BOW=bow_clusters,
            AGG=agg_clusters
        )
        
        # Extract updated clusters
        hdbscan_clusters = updated_clusters['HDBSCAN']
        bow_clusters = updated_clusters['BOW']
        agg_clusters = updated_clusters['AGG']
        
        return hdbscan_clusters, bow_clusters, agg_clusters
    
    if (
        os.path.exists(HDBSCAN_CACHE_FILE) 
        and os.path.exists(BOW_CACHE_FILE) 
        and os.path.exists(AGG_CACHE_FILE)
    ):    
        print("PATHS ALREADY EXIST")
        
        with open(HDBSCAN_CACHE_FILE, "rb") as f:
            hdbscan_clusters = pickle.load(f)

        with open(BOW_CACHE_FILE, "rb") as f:
            bow_clusters = pickle.load(f)

        with open(AGG_CACHE_FILE, "rb") as f:
            agg_clusters = pickle.load(f)

        print("Clusters loaded from cache.")
        bucket_of_chunks = cache_helpers.get_bucket_of_chunks()
        if min(len(hdbscan_clusters), len(bow_clusters), len(agg_clusters)) == 0:
            bow_clusters, hdbscan_clusters, agg_clusters = await cache_helpers.raw_chunks_to_groups_of_clusters(bucket_of_chunks)
        else:
            # Update clusters with new chunks
            updated_clusters = await new_chunks.guide_new_chunks(
                bucket_of_chunks,
                HDBSCAN=hdbscan_clusters,
                BOW=bow_clusters,
                AGG=agg_clusters
            )
            hdbscan_clusters = updated_clusters['HDBSCAN']
            bow_clusters = updated_clusters['BOW']
            agg_clusters = updated_clusters['AGG']
    else:
        cache_helpers.wipe_off_database()
        bucket_of_chunks = await cache_helpers.get_bucket_of_chunks()
        bow_clusters, hdbscan_clusters, agg_clusters = await cache_helpers.raw_chunks_to_groups_of_clusters(bucket_of_chunks)

    saving.save_clusters(
        hdbscan_clusters,
        bow_clusters,
        agg_clusters
    )
    return hdbscan_clusters, bow_clusters, agg_clusters



#EXPOSEDAPI
async def load_post_clusters(entities: list[Entity] = None) -> dict[str, dict]:

    result = {}
    entities = entities or load.load_entities()
    await asyncio.sleep(0)
    posts_by_entity = await fetch_posts.get_buckets_of_posts(
        await fetch_posts.get_all_posts(),
        entities
    )

    for entity, posts in posts_by_entity.items():

        queue, hdbscan_clusters, bow_clusters, agg_clusters = (
            cache_helpers.load_entity_state(entity)
        )
        posts = await cache_helpers.remove_duplicates(
            posts,
            hdbscan_clusters,
            bow_clusters,
            agg_clusters,
            queue
        )

        updated = await new_chunks.guide_new_chunks( # rabbit
            posts,
            entity,
            HDBSCAN=hdbscan_clusters,
            BOW=bow_clusters,
            AGG=agg_clusters
        )

        updated["QUEUE"] = queue_service.get_waiting_chunks(entity)

        await cache_helpers.save_entity_state(
            entity,
            updated
        )

        result[entity.name] = {
            "bm25": updated["BOW"],
            "hdbscan": updated["HDBSCAN"],
            "aggregate": updated["AGG"]
        }

    return result


# this one for testing only
if __name__ == '__main__' : 
    def resolve_entity(entity: str) -> Entity:
        return entity if isinstance(entity , Entity) else load.get_entity(entity)
    load_post_clusters([resolve_entity('bill_gates')])

