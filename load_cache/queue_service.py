from data_structures import Cluster , Chunk
import pickle,datetime,numpy as np,os
from load_cache.cache_helpers import trigger_global_reclustering


WAITING_QUEUE_FILE = "load_cache/waiting_queue.pkl"



def update_cache(algorithm : str , group_of_clusters : list[Cluster]) :
    assert algorithm in ["HDBSCAN" , "BOW", "AGG"]
    with open(f"load_cache/{algorithm}_clusters.pkl","wb") as f:
        pickle.dump(group_of_clusters, f)

def get_queue():
    if os.path.exists(WAITING_QUEUE_FILE):
        with open(WAITING_QUEUE_FILE, "rb") as f:
            return pickle.load(f)
    return []



def add_to_waiting_queue(chunk: Chunk, threshold: float) -> bool:
    """
    Add chunk to global waiting queue.
    
    Args:
        chunk: The chunk to add
        threshold: The queue size threshold (calculated from smallest algorithm)
    
    Returns:
        True if queue needs emptying (threshold reached), False otherwise
    """
    # Load existing queue
    queue = get_queue()

    # Add chunk directly (no duplicate check needed)
    queue.append({
        "chunk": chunk,
        "timestamp": datetime.datetime.now().isoformat()
    })

    print(f"QUEUE SERVICE: {len(queue)} chunks in queue, threshold = {threshold}")
    
    # Save queue
    with open(WAITING_QUEUE_FILE, "wb") as f:
        pickle.dump(queue, f)
    
    # Check if threshold reached
    if len(queue) > threshold:
        print(f"len_queue = {len(queue)} > {threshold}\nThreshold reached")
        return True
    
    print(f"len_queue = {len(queue)} <= {threshold}\nThreshold not reached")
    return False



def get_waiting_chunks() -> list[Chunk]:
    """
    Get all waiting chunks from the queue file.
    
    Returns:
        List of chunks in the waiting queue
    """
    if os.path.exists(WAITING_QUEUE_FILE):
        with open(WAITING_QUEUE_FILE, "rb") as f:
            queue = pickle.load(f)
            return [item["chunk"] for item in queue]
    return []



def clear_waiting_queue() -> None:
    """
    Clear the waiting queue file.
    """
    if os.path.exists(WAITING_QUEUE_FILE):
        os.remove(WAITING_QUEUE_FILE)




    

        
    