from data_structures import Cluster , Chunk
import pickle,datetime,numpy as np,os
from load_cache.cache_helpers import trigger_global_reclustering


WAITING_QUEUE_FILE = "load_cache/waiting_queue.pkl"



def update_cache(algorithm : str , group_of_clusters : list[Cluster]) :
    assert algorithm in ["HDBSCAN" , "BOW", "AGG"]
    with open(f"load_cache/{algorithm}_clusters.pkl","wb") as f:
        pickle.dump(group_of_clusters, f)

def add_to_waiting_queue(chunk: Chunk, group_of_clusters: list[Cluster]):
    if os.path.exists(WAITING_QUEUE_FILE):
        with open(WAITING_QUEUE_FILE, "rb") as f:
            queue = pickle.load(f)
    else:
        queue = []

    # prevent duplicates
    exists = any(
        item["chunk"].article_id == chunk.article_id and
        item["chunk"].chunk_id == chunk.chunk_id
        for item in queue
    )

    if not exists:
        queue.append({
            "chunk": chunk,
            "timestamp": datetime.datetime.now().isoformat()
        })

    threshold = 0.25 * np.median(
        [len(group.chunks) for group in group_of_clusters]
    )
    print("QUEUE SERVICE")
    print(len(queue))
    print(threshold)
    if len(queue) > threshold:
        queue = trigger_global_reclustering(
            queue,
            group_of_clusters
        )

    with open(WAITING_QUEUE_FILE, "wb") as f:
        pickle.dump(queue, f)

        
    