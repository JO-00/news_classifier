from Synthesize.extract_clusters import detect_macro_clusters
from Synthesize.topic_labeling import label_clusters
from chunk_extractor.chunk_slice import fetch_chunks
from semantic.chunks.chunk_relevance import build_core_corpus
from semantic.clustering import hdb_cluster
from contextual.clustering import bow_cluster 
from data_structures import Cluster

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




def trigger_global_reclustering(queue, group_of_clusters):

    all_chunks = []

    # old knowledge
    for cluster in group_of_clusters:
        all_chunks.extend(cluster.chunks)

    # new uncertain knowledge
    all_chunks.extend(
        item["chunk"]
        for item in queue
    )

    all_chunks = list(set(all_chunks))

    random.shuffle(all_chunks)

    bow_clusters, hdbscan_clusters , agg_clusters = raw_chunks_to_groups_of_clusters(all_chunks)


    save_clusters(
        hdbscan_clusters,
        bow_clusters,
        agg_clusters
    )

    return []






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




