from Introduce_chunks import metrics
from data_structures import *
from Synthesize.extract_clusters import build_entity_profile
from Synthesize.topic_labeling import label_clusters
from load_cache import queue_service

import numpy as np



def assign_chunk_to_cluster(
    chunk: Chunk,
    clusters: list[Cluster]
) -> Cluster: #returns either Cluster or None to say where a chunk should lay

    distances = metrics.calculate_closeness(chunk, clusters)

    # distances is probably {cluster_id: similarity}
    ranked = sorted(
        distances.items(),
        key=lambda x: x[1],
        reverse=True
    )

    if len(ranked) < 2:
        return None

    print("\nSimilarity ranking:")
    for cluster_id, score in ranked:
        print(f"Cluster {cluster_id}: {score:.4f}")


    similarities = [score for _, score in ranked]

    area = sum(similarities) / len(similarities)
    relative_margin = (similarities[0] - similarities[1]) / similarities[0]
    

    print(f"\narea(mean similarity) = {area}")
    print(f"relative_margin = {relative_margin}")


    # winner
    best_cluster_id = ranked[0][0]

    best_cluster = clusters[best_cluster_id]

    print("\n\n======== BEST CLUSTER ========")
    print(f"Cluster ID: {best_cluster.id}")
    print(f"Label: {best_cluster.label}")
    print(f"Chunks: {len(best_cluster.chunks)}")


    for c in best_cluster.chunks:
        print(
            f"""
--- Chunk {c.chunk_id} (article {c.article_id}) ---
{c.chunk_text[:500]}
"""
        )

    if relative_margin >= 0.7:
        return clusters[best_cluster_id]
    if relative_margin <=0.3:
        return None
    return best_cluster if area < 0.3 else None




def append_chunk_to_cluster(
        chunk : Chunk , cluster : Cluster
):
    cluster.centroid_embedding = np.mean([chunk.chunk_embedding] + 
            [C.chunk_embedding for C in cluster.chunks],
            axis=0
        ).tolist()
    cluster.chunks.append(chunk)
    cluster.change_ratio = (cluster.change_ratio * len(cluster.chunks) + 1 ) / len(cluster.chunks)
    cluster.entity_profile = build_entity_profile(cluster.chunks)
    if cluster.change_ratio > 0.25 :
        label_clusters([cluster])
        cluster.change_ratio = 0



def calculate_threshold(cluster_groups: list[list[Cluster]]) -> float:
    """
    Calculate queue threshold based on the smallest algorithm.
    
    Args:
        cluster_groups: List of cluster groups from all algorithms
    
    Returns:
        Threshold value (0.25 * total chunks in smallest algorithm)
    """
    # Find the algorithm with the fewest total chunks across all its clusters
    smallest_group = min(
        cluster_groups,
        key=lambda clusters: sum(len(cluster.chunks) for cluster in clusters)
    )
    
    # Calculate total chunks in the smallest algorithm
    total_chunks = sum(len(cluster.chunks) for cluster in smallest_group)
    
    # Threshold is 25% of that total
    threshold = 0.25 * total_chunks
    
    print(f"Smallest algorithm has {total_chunks} total chunks")
    print(f"Queue threshold = {threshold}")
    
    return threshold


def guide_new_chunks(
    chunks: list[Chunk],
    **kwargs: list[Cluster]  # HDBSCAN, BOW, AGG
) -> dict[str, list[Cluster]]:  # Return updated clusters
    """
    Guides new chunks to appropriate clusters for EACH algorithm independently.
    Each algorithm has its own perspective and clusters.
    Returns updated cluster groups.
    """
    # Calculate threshold once at the start
    all_cluster_groups = list(kwargs.values())
    threshold = calculate_threshold(all_cluster_groups)
    
    for chunk in chunks:
        chunk_added_to_queue = False
        
        for algorithm_name, cluster_group in kwargs.items():
            target_cluster = assign_chunk_to_cluster(chunk, cluster_group)
            
            if target_cluster is not None:
                append_chunk_to_cluster(chunk, target_cluster)
                queue_service.update_cache(algorithm_name, cluster_group)
            else:
                if not chunk_added_to_queue:
                    threshold_reached = queue_service.add_to_waiting_queue(chunk, threshold)
                    chunk_added_to_queue = True
                    
                    if threshold_reached:
                        print(f"Queue threshold reached. Triggering global reclustering...")
                        
                        waiting_chunks = queue_service.get_waiting_chunks()
                        
                        new_cluster_groups = queue_service.trigger_global_reclustering(
                            chunks,
                            waiting_chunks,
                            all_cluster_groups
                        )
                        
                        algorithm_names = list(kwargs.keys())
                        for idx, algo_name in enumerate(algorithm_names):
                            kwargs[algo_name] = new_cluster_groups[idx]
                        
                        queue_service.clear_waiting_queue()
                        print("Global reclustering complete. Queue is now empty.")
                        
                        # Return updated clusters
                        return kwargs
    
    # Return updated clusters (even if no reclustering happened)
    return kwargs




    



