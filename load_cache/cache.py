import pickle, os
from Introduce_chunks import new_chunks
from load_cache import cache_helpers
 



HDBSCAN_CACHE_FILE = "load_cache/HDBSCAN_clusters.pkl"
BOW_CACHE_FILE = "load_cache/BOW_clusters.pkl"
AGG_CACHE_FILE ="load_cache/AGG_clusters.pkl"



#EXPOSED API
def load_clusters():

    

    if (
        os.path.exists(HDBSCAN_CACHE_FILE) 
        and os.path.exists(BOW_CACHE_FILE) 
        and os.path.exists(AGG_CACHE_FILE)
    ):    
        
        with open(HDBSCAN_CACHE_FILE, "rb") as f:
            hdbscan_clusters = pickle.load(f)

        with open(BOW_CACHE_FILE, "rb") as f:
            bow_clusters = pickle.load(f)

        with open(AGG_CACHE_FILE, "rb") as f:
            agg_clusters = pickle.load(f)

        print("Clusters loaded from cache.")

        for chunk in cache_helpers.get_bucket_of_chunks():
            new_chunks.guide_new_chunk(
                chunk,
                HDBSCAN=hdbscan_clusters ,
                BOW= bow_clusters ,
                AGG= agg_clusters
            )

    else:
        cache_helpers.wipe_off_database()
        bucket_of_chunks = cache_helpers.get_bucket_of_chunks()
        bow_clusters, hdbscan_clusters , agg_clusters = cache_helpers.raw_chunks_to_groups_of_clusters(bucket_of_chunks)


    cache_helpers.save_clusters(
        hdbscan_clusters,
        bow_clusters,
        agg_clusters
    )

    return hdbscan_clusters, bow_clusters , agg_clusters












