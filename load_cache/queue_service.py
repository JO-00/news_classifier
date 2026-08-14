from data_structures import Cluster , Chunk, Entity, Post
import pickle,datetime,numpy as np,os
from load_cache import cache_helpers


#WAITING_QUEUE_FILE = "load_cache/waiting_queue.pkl"
BASE_PATH=f"./load_cache/data"



def update_cache(algorithm : str , group_of_clusters : list[Cluster], entity : Entity) :
    assert algorithm in ["HDBSCAN" , "BOW", "AGG"]
    if not entity:

        with open(f"/load_cache/{algorithm}.pkl","wb") as f:
            pickle.dump(group_of_clusters, f)
            return

    with open(f"{BASE_PATH}/{entity.name}/{algorithm.lower()}.pkl","wb") as f:
        pickle.dump(group_of_clusters, f)





def add_to_waiting_queue(chunk: Chunk | Post, threshold: float, entity : Entity) -> bool:
    """
    Add chunk to global waiting queue.
    
    Args:
        chunk: The chunk to add
        threshold: The queue size threshold (calculated from smallest algorithm)
    
    Returns:
        True if queue needs emptying (threshold reached), False otherwise
    """
    # Load existing queue

    queue = cache_helpers.get_queue(entity)
    if chunk in [item["chunk"] for item in queue]:
        return True

    # Add chunk directly (no duplicate check needed)
    queue.append({
        "chunk": chunk,
        "timestamp": datetime.datetime.now().isoformat()
    })

    print(f"QUEUE SERVICE: {len(queue)} chunks in queue, threshold = {threshold}")
    
    # Save queue
    if entity:
        if not os.path.exists(f"{BASE_PATH}/{entity.name}"):
            os.mkdir(f"{BASE_PATH}/{entity.name}")
        with open(f"{BASE_PATH}/{entity.name}/queue.pkl", "wb") as f:
            pickle.dump(queue, f)
    else:
        with open("./load_cache/QUEUE.pkl", "wb") as f:
            pickle.dump(queue, f)

    
    # Check if threshold reached
    if len(queue) > threshold:
        print(f"len_queue = {len(queue)} > {threshold}\nThreshold reached")
        return True
    
    print(f"len_queue = {len(queue)} <= {threshold}\nThreshold not reached")
    return False



def get_waiting_chunks(entity : Entity) -> list[Chunk]:
    """
    Get all waiting chunks from the queue file.
    
    Returns:
        List of chunks in the waiting queue
    """
    if not entity:
        if os.path.exists("load_cache/QUEUE.pkl"):
            with open("load_cache/QUEUE.pkl" , "rb") as f:
                return pickle.load(f)
        return []
    
    if os.path.exists(f"{BASE_PATH}/{entity.name}/queue.pkl"):
        with open(f"{BASE_PATH}/{entity.name}/queue.pkl", "rb") as f:
            return pickle.load(f)
    return []



def clear_waiting_queue(entity : Entity) -> None:
    """
    Clear the waiting queue file.
    """
    if not entity:
        if os.path.exists("load_cache/QUEUE.pkl"):
            os.remove("load_cache/QUEUE.pkl")
        return
    if os.path.exists(f"{BASE_PATH}/{entity.name}/queue.pkl"):
        os.remove(f"{BASE_PATH}/{entity.name}/queue.pkl")




    


        
    