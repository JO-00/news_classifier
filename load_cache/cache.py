import os
import pickle

from chunk_extractor.chunk_slice import fetch_chunks
from semantic.chunks.chunk_relevance import build_core_corpus
from semantic.clustering import hdb_cluster
from contextual.clustering import bow_cluster  
from data_structures import Chunk


HDBSCAN_CACHE_FILE = "load_cache/HDBSCAN_clusters.pkl"
BOW_CACHE_FILE = "load_cache/BOW_clusters.pkl"


# INTERNAL
def save_clusters(
    hdbscan_clusters: dict[int, list[Chunk]],
    bow_clusters: dict[int, list[Chunk]]
):
    with open(HDBSCAN_CACHE_FILE, "wb") as f:
        pickle.dump(hdbscan_clusters, f)

    print("HDBSCAN clusters saved.")

    with open(BOW_CACHE_FILE, "wb") as f:
        pickle.dump(bow_clusters, f)

    print("BOW clusters saved.")


#INTERNAL
def get_bucket_of_chunks(refresh: bool):

    print(
        "Refreshing clusters..."
        if refresh
        else "No cluster cache found. Building clusters..."
    )

    # Extraction + core corpus
    articles, chunks = fetch_chunks()

    bucket_of_chunks = build_core_corpus(
        chunks,
        articles
    )

    return bucket_of_chunks, articles



#EXPOSED API
def load_clusters(refresh=False):

    if (
        not refresh
        and os.path.exists(HDBSCAN_CACHE_FILE)
        and os.path.exists(BOW_CACHE_FILE)
    ):
        with open(HDBSCAN_CACHE_FILE, "rb") as f:
            hdbscan_clusters = pickle.load(f)

        with open(BOW_CACHE_FILE, "rb") as f:
            bow_clusters = pickle.load(f)

        print("Clusters loaded from cache.")

        return hdbscan_clusters, bow_clusters


    bucket_of_chunks, articles = get_bucket_of_chunks(refresh)


    bow_clusters = bow_cluster.cluster_chunks(
        chunks=bucket_of_chunks
    )

    hdbscan_clusters = hdb_cluster.cluster_chunks(
        chunks=bucket_of_chunks,
        number_of_articles=len(articles)
    )


    save_clusters(
        hdbscan_clusters,
        bow_clusters
    )

    return hdbscan_clusters, bow_clusters