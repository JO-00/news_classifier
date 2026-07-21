import pickle, os
from Introduce_chunks import new_chunks
from load_cache import cache_helpers
from data_structures import Cluster 



HDBSCAN_CACHE_FILE = "load_cache/HDBSCAN_clusters.pkl"
BOW_CACHE_FILE = "load_cache/BOW_clusters.pkl"
AGG_CACHE_FILE ="load_cache/AGG_clusters.pkl"




#EXPOSED API
def load_clusters(defined: bool = False, **kwargs):
    """
    Load or update clusters with new chunks.
    
    Args:
        defined (bool): If True, use provided clusters from kwargs
        **kwargs: Should contain 'HDBSCAN', 'BOW', and 'AGG' cluster objects
    """
    if defined:
        print("I AM DEFINED")
        # Extract clusters from kwargs
        hdbscan_clusters = kwargs.get('HDBSCAN')
        bow_clusters = kwargs.get('BOW')
        agg_clusters = kwargs.get('AGG')
        
        # Get updated clusters from guide_new_chunks
        updated_clusters = new_chunks.guide_new_chunks(
            cache_helpers.get_bucket_of_chunks(),
            HDBSCAN=hdbscan_clusters,
            BOW=bow_clusters,
            AGG=agg_clusters
        )
        
        # Extract updated clusters
        hdbscan_clusters = updated_clusters['HDBSCAN']
        bow_clusters = updated_clusters['BOW']
        agg_clusters = updated_clusters['AGG']
        
        return hdbscan_clusters, bow_clusters, agg_clusters
    
    print("I AINT DEFINED")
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
            bow_clusters, hdbscan_clusters, agg_clusters = cache_helpers.raw_chunks_to_groups_of_clusters(bucket_of_chunks)
        else:
            # Update clusters with new chunks
            updated_clusters = new_chunks.guide_new_chunks(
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
        bucket_of_chunks = cache_helpers.get_bucket_of_chunks()
        bow_clusters, hdbscan_clusters, agg_clusters = cache_helpers.raw_chunks_to_groups_of_clusters(bucket_of_chunks)

    cache_helpers.save_clusters(
        hdbscan_clusters,
        bow_clusters,
        agg_clusters
    )
    return hdbscan_clusters, bow_clusters, agg_clusters










