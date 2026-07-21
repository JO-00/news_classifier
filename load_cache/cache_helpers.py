from Synthesize.extract_clusters import detect_macro_clusters
from Synthesize.topic_labeling import label_clusters
from chunk_extractor.chunk_slice import fetch_chunks
from semantic.chunks.chunk_relevance import build_core_corpus
from semantic.clustering import hdb_cluster
from contextual.clustering import bow_cluster 
from data_structures import Cluster , Chunk
import main_helpers
import pickle,random ,os ,shutil,json


HDBSCAN_CACHE_FILE = "load_cache/HDBSCAN_clusters.pkl"
BOW_CACHE_FILE = "load_cache/BOW_clusters.pkl"
AGG_CACHE_FILE ="load_cache/AGG_clusters.pkl"

def save_clusters(
    hdbscan_clusters: list[Cluster],
    bow_clusters: list[Cluster],
    agg_clusters : list[Cluster]
):
    with open(HDBSCAN_CACHE_FILE, "wb") as f:
        pickle.dump(hdbscan_clusters, f)

    print("HDBSCAN clusters saved.")

    with open(BOW_CACHE_FILE, "wb") as f:
        pickle.dump(bow_clusters, f)

    print("BOW clusters saved.")

    with open(AGG_CACHE_FILE, "wb") as f:
        pickle.dump(agg_clusters, f)

    print("AGG clusters saved.")




def get_bucket_of_chunks():

    # Extraction + core corpus
    articles, chunks = fetch_chunks()
    if not chunks:
        return []
    bucket_of_chunks = build_core_corpus(
        chunks,
        articles
    )

    return bucket_of_chunks



def raw_chunks_to_groups_of_clusters(bucket_of_chunks):

    bow_clusters = bow_cluster.cluster_chunks(chunks=bucket_of_chunks)
    hdbscan_clusters = hdb_cluster.cluster_chunks(chunks=bucket_of_chunks)
    agg_clusters = detect_macro_clusters(hdbscan_clusters , bow_clusters)

    label_clusters(bow_clusters)
    label_clusters(hdbscan_clusters)
    label_clusters(agg_clusters)


    return bow_clusters, hdbscan_clusters , agg_clusters




def trigger_global_reclustering(
    new_chunks: list[Chunk], 
    waiting_chunks: list[Chunk], 
    all_cluster_groups: list[list[Cluster]]
) -> list[list[Cluster]]:
    """
    Perform global reclustering on ALL chunks and track stability metrics.
    
    Args:
        new_chunks: New chunks being processed
        waiting_chunks: Chunks in the waiting queue
        all_cluster_groups: List of all cluster groups from each algorithm
    
    Returns:
        List of new cluster groups [hdbscan_clusters, bow_clusters, agg_clusters]
    """
    # Extract old clusters (before reclustering)
    old_hdbscan = all_cluster_groups[0]  # HDBSCAN
    old_bow = all_cluster_groups[1]      # BOW
    old_agg = all_cluster_groups[2]      # AGGREGATE
    
    # Helper functions for stability calculation
    def get_cluster_sets(clusters):
        """Convert clusters into sets of chunk identifiers"""
        return [
            {
                (chunk.article_id, chunk.chunk_id)
                for chunk in cluster.chunks
            }
            for cluster in clusters
        ]
    
    def jaccard(a, b):
        """Calculate Jaccard similarity between two sets"""
        if not a and not b:
            return 1.0
        union = a | b
        if len(union) == 0:
            return 0.0
        return len(a & b) / len(union)
    
    def calculate_stability(old_clusters, new_clusters):
        """Calculate stability between old and new clusterings"""
        old_sets = get_cluster_sets(old_clusters)
        new_sets = get_cluster_sets(new_clusters)
        
        if len(old_sets) == 0 or len(new_sets) == 0:
            return 0.0
        
        # old -> new: for each old cluster, find best matching new cluster
        old_score = 0
        for old_cluster in old_sets:
            best = max(
                jaccard(old_cluster, new_cluster)
                for new_cluster in new_sets
            )
            old_score += best
        old_score /= len(old_sets)
        
        # new -> old: for each new cluster, find best matching old cluster
        new_score = 0
        for new_cluster in new_sets:
            best = max(
                jaccard(new_cluster, old_cluster)
                for old_cluster in old_sets
            )
            new_score += best
        new_score /= len(new_sets)
        
        return (old_score + new_score) / 2
    
    # 1. Collect all existing chunks from old clusters
    all_chunks = []
    seen = set()
    
    for cluster_group in all_cluster_groups:
        for cluster in cluster_group:
            for chunk in cluster.chunks:
                key = (chunk.article_id, chunk.chunk_id)
                if key not in seen:
                    seen.add(key)
                    all_chunks.append(chunk)
    
    print(f"Existing unique chunks: {len(all_chunks)}")
    
    # 2. Add new chunks
    print(f"New chunks: {len(new_chunks)}")
    for chunk in new_chunks:
        key = (chunk.article_id, chunk.chunk_id)
        if key not in seen:
            seen.add(key)
            all_chunks.append(chunk)
    
    # 3. Add waiting chunks
    print(f"Waiting chunks: {len(waiting_chunks)}")
    for chunk in waiting_chunks:
        key = (chunk.article_id, chunk.chunk_id)
        if key not in seen:
            seen.add(key)
            all_chunks.append(chunk)
    
    print(f"Total chunks before reclustering: {len(all_chunks)}")
    
    # 4. Shuffle and recluster
    random.shuffle(all_chunks)
    
    # Generate new clusters for all algorithms
    bow_clusters, hdbscan_clusters, agg_clusters = raw_chunks_to_groups_of_clusters(all_chunks)
    
    # 5. Calculate stability metrics
    hdbscan_stability = calculate_stability(old_hdbscan, hdbscan_clusters)
    bow_stability = calculate_stability(old_bow, bow_clusters)
    agg_stability = calculate_stability(old_agg, agg_clusters)
    main_helpers.update_stability_curve(
        bm25_score=bow_stability,
        hdbscan_score=hdbscan_stability,
        agg_score=agg_stability
    )
    
    print("Stability Metrics:")
    print(f"HDBSCAN: {hdbscan_stability:.4f}")
    print(f"BOW (BM25): {bow_stability:.4f}")
    print(f"AGGREGATE: {agg_stability:.4f}")
    print(f"Stability curves: {len(main_helpers.get_stability_curve()['hdbscan'])} points recorded")
    
    # 7. Save the new clusters
    save_clusters(
        hdbscan_clusters,
        bow_clusters,
        agg_clusters
    )
    
    # 8. Return the new cluster groups (order: hdbscan, bow, agg)
    return [hdbscan_clusters, bow_clusters, agg_clusters]




def wipe_off_database():
    with open("config.json" , "rb") as f:
        dir_path = json.loads(f.read())["database_path"]

    dir_path = "articles.db" if not dir_path else dir_path

    if os.path.exists(dir_path):
        try:
            shutil.rmtree(dir_path)
            print(f"Deleted directory: {dir_path}")
        except OSError as e:
            print(f"Error: {e.filename} - {e.strerror}")




