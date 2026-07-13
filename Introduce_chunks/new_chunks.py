from Introduce_chunks import metrics
from data_structures import *
from Synthesize.extract_clusters import build_entity_profile
from Synthesize.topic_labeling import label_clusters
from load_cache import queue_service

import numpy as np



def assign(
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
        return False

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




def append_chunk(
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




def guide_new_chunk (
        chunk : Chunk,
        **kwargs : list[Cluster]
):
    #how to call : guide_new_chunk (chunk , HDBSCAN : list[Cluster] , BOW : list[Cluster] , AGG : list[Cluster])
    for algorithm , group_of_clusters in kwargs.items():
        target_cluster = assign(chunk , group_of_clusters)
        if target_cluster :
            append_chunk(chunk , target_cluster)
            queue_service.update_cache(algorithm , group_of_clusters)
        else :
            queue_service.add_to_waiting_queue(chunk , group_of_clusters)









    



