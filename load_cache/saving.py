from data_structures import *
import pickle
BASE_PATH=f"./load_cache/data"
HDBSCAN_CACHE_FILE = "load_cache/HDBSCAN_clusters.pkl"
BOW_CACHE_FILE = "load_cache/BOW_clusters.pkl"
AGG_CACHE_FILE = "load_cache/AGG_clusters.pkl"
def save_clusters(
    hdbscan_clusters: list[Cluster] = [],
    bow_clusters: list[Cluster] = [],
    agg_clusters : list[Cluster] = [],
    entity : Entity = None
):
    if entity:
        if hdbscan_clusters:
            with open(f"{BASE_PATH}/{entity.name}/hdbscan.pkl", "wb") as f:
                pickle.dump(hdbscan_clusters, f)

            print("HDBSCAN clusters saved.")
        if bow_clusters:
            with open(f"{BASE_PATH}/{entity.name}/bow.pkl", "wb") as f:
                pickle.dump(bow_clusters, f)

            print("BOW clusters saved.")
        if agg_clusters:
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
