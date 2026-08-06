from ChunkingService.Synthesize.extract_clusters import detect_macro_clusters
from ChunkingService.Synthesize.topic_labeling import label_clusters
from ChunkingService.chunk_extractor.chunk_slice import fetch_chunks
from ChunkingService.semantic.chunks.chunk_relevance import build_core_corpus
from ChunkingService.semantic.clustering import hdb_cluster
from ChunkingService.contextual.clustering import bow_cluster 
from data_structures import Cluster , Chunk , Post , Entity , post_to_chunk
import main_helpers
from ChunkingService.chunk_extractor.fetch_articles import db_api
import pickle,random ,os ,shutil,json

import os
import pickle


HDBSCAN_CACHE_FILE = "load_cache/HDBSCAN_clusters.pkl"
BOW_CACHE_FILE = "load_cache/BOW_clusters.pkl"
AGG_CACHE_FILE ="load_cache/AGG_clusters.pkl"
BASE_PATH = "load_cache/data"

def save_clusters(
    hdbscan_clusters: list[Cluster],
    bow_clusters: list[Cluster],
    agg_clusters : list[Cluster],
    entity : Entity = None
):
    if entity:
        with open(f"{BASE_PATH}/{entity.name}/hdbscan.pkl", "wb") as f:
            pickle.dump(hdbscan_clusters, f)

        print("HDBSCAN clusters saved.")

        with open(f"{BASE_PATH}/{entity.name}/bow.pkl", "wb") as f:
            pickle.dump(bow_clusters, f)

        print("BOW clusters saved.")

        with open(f"{BASE_PATH}/{entity.name}/agg.pkl", "wb") as f:
            pickle.dump(agg_clusters, f)

        print("AGG clusters saved.")
    else:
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



def raw_chunks_to_groups_of_clusters(bucket : list[Chunk] | list[Post]):

    bow_clusters = bow_cluster.cluster_chunks(chunks=bucket)
    hdbscan_clusters = hdb_cluster.cluster_chunks(chunks=bucket)
    agg_clusters = detect_macro_clusters(hdbscan_clusters , bow_clusters)

    label_clusters(bow_clusters)
    label_clusters(hdbscan_clusters)
    label_clusters(agg_clusters)


    return bow_clusters, hdbscan_clusters , agg_clusters

def load_entity_clusters(entity : Entity, track_id : str):
    names = {"bm25" : "bow" , "hdbscan" : "hdbscan" , "aggregate" : "agg"}
    if os.path.exists(f"{BASE_PATH}/{entity.name}") and os.path.exists(f"{BASE_PATH}/{entity.name}/{names[track_id]}.pkl"):
        with open(f"{BASE_PATH}/{entity.name}/{names[track_id]}.pkl", "rb") as f:
            return pickle.load(f)
    return []


def trigger_global_reclustering(
    new_chunks: list[Chunk] | list[Post], 
    waiting_chunks: list[Chunk] | list[Post], 
    all_cluster_groups: list[list[Cluster]],
    entity : Entity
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
    
    
    def jaccard(a, b):
        """Calculate Jaccard similarity between two sets"""
        if not a and not b:
            return 1.0
        a,b = set(a) , set(b)
        union = a | b
        if len(union) == 0:
            return 0.0
        return len(a & b) / len(union)
    
    def calculate_stability(old_clusters, new_clusters):
        """Calculate stability between old and new clusterings"""
        old_sets = set(old_clusters)
        new_sets = set(new_clusters)
        
        if len(old_sets) == 0 or len(new_sets) == 0:
            return 0.0
        
        # old -> new: for each old cluster, find best matching new cluster
        old_score = 0
        for old_cluster in old_sets:
            best = max(
                jaccard(old_cluster.chunks, new_cluster.chunks)
                for new_cluster in new_sets
            )
            old_score += best
        old_score /= len(old_sets)
        
        # new -> old: for each new cluster, find best matching old cluster
        new_score = 0
        for new_cluster in new_sets:
            best = max(
                jaccard(new_cluster.chunks, old_cluster.chunks)
                for old_cluster in old_sets
            )
            new_score += best
        new_score /= len(new_sets)
        
        return (old_score + new_score) / 2
    
    # 1. Collect all existing chunks from old clusters
    all_chunks = [chunk for cluster_group in all_cluster_groups for cluster in cluster_group for chunk in cluster.chunks]
    all_chunks += new_chunks
    all_chunks += waiting_chunks
    all_chunks = list(set(all_chunks))
    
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
        agg_score=agg_stability,
        entity=entity
    )
    
    print("Stability Metrics:")
    print(f"HDBSCAN: {hdbscan_stability:.4f}")
    print(f"BOW (BM25): {bow_stability:.4f}")
    print(f"AGGREGATE: {agg_stability:.4f}")
    print(f"Stability curves: {len(main_helpers.get_stability_curve(entity)['hdbscan'])} points recorded")
    
    # 7. Save the new clusters
    save_clusters(
        hdbscan_clusters,
        bow_clusters,
        agg_clusters,
        entity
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



def load_entity_state(entity : Entity):
    def load_data(path):
        if os.path.exists(BASE_PATH + path):
            with open(BASE_PATH + path, "rb") as f:
                return pickle.load(f)
        return []
    
    BASE_PATH=f"./load_cache/data/{entity.name}"
    queue = load_data("/queue.pkl")
    hdbscan_clusters = load_data("/hdbscan.pkl")
    bow_clusters = load_data("/bow.pkl")
    agg_clusters = load_data("/agg.pkl")
    return queue,hdbscan_clusters , bow_clusters , agg_clusters
    


def remove_duplicates(
    posts: list[Post],
    hdbscan_clusters: list[Cluster],
    bow_clusters: list[Cluster],
    agg_clusters: list[Cluster],
    queue
) -> list[Post]:

    existing_hashes = set()

    # Existing clustered posts
    for clusters in [hdbscan_clusters, bow_clusters, agg_clusters]:
        for cluster in clusters:
            for chunk in cluster.chunks:
                existing_hashes.add(chunk.content_hash)

    # Waiting queue posts
    for item in queue:
        chunk = item["chunk"]
        existing_hashes.add(chunk.content_hash)

    # Keep only unseen posts
    unique_posts = []

    seen_new = set()

    for post in posts:
        if post.content_hash in existing_hashes:
            continue

        if post.content_hash in seen_new:
            continue

        seen_new.add(post.content_hash)
        unique_posts.append(post)
    print(f"we're left with {len(unique_posts)} posts")
    return unique_posts


def get_queue(entity : Entity | str):
    if isinstance(entity , Entity):
        entity = entity.name
    if os.path.exists(f"{BASE_PATH}/{entity}/queue.pkl"):
        with open(f"{BASE_PATH}/{entity}/queue.pkl", "rb") as f:
            return pickle.load(f)
    return []

ENTITY_CACHE_ROOT = "load_cache/data/"
def load_entity_overview(entity : Entity) -> dict:
    conn,curr = db_api.open_db()
    curr.execute('''
        select count(docs.*) from documents docs
        join sources src on src.id = docs.source_id
        join entities ent on src.id = any(ent.source_ids)
        where ent.name = %s
    ''',(entity.name,))
    post_count = curr.fetchone()[0]
    queue_size = len(get_queue(entity)) 
    bm25 = load_entity_clusters(entity, "bm25")
    hdbscan = load_entity_clusters(entity, "hdbscan")
    aggregate = load_entity_clusters(entity, "aggregate")
    db_api.close_db(conn, curr)
    return {
        "post_count": post_count,
        "queue_size": queue_size,
        "cluster_counts": {
            "bm25": len(bm25),
            "hdbscan": len(hdbscan),
            "aggregate": len(aggregate)
        }
    }

            







def save_entity_state(
    entity,
    state: dict
):
    """
    Save clustering state for one entity.

    Expected state:
    {
        "HDBSCAN": list[Cluster],
        "BOW": list[Cluster],
        "AGG": list[Cluster],
        "QUEUE": list
    }
    """
    entity_dir = ENTITY_CACHE_ROOT+entity.name+"/"
    if not os.path.exists(entity_dir):
        os.mkdir(entity_dir)


    files = {
        "HDBSCAN": "HDBSCAN.pkl",
        "BOW": "BOW.pkl",
        "AGG": "AGG.pkl",
        "QUEUE": "QUEUE.pkl"
    }


    for key, filename in files.items():

        if key not in state:
            continue

        path = entity_dir + filename

        with open(path, "wb") as f:
            pickle.dump(
                state[key],
                f
            )

        print(
            f"{entity.name}: {key} saved."
        )




if __name__ == "__main__":
    from EntityService import load
    def resolve_entity(entity: str) -> Entity:
        return entity if isinstance(entity , Entity) else load.get_entity(entity)
    print(load_entity_overview(resolve_entity("bill_gates")))