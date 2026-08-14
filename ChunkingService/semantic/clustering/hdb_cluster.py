import numpy as np
import hdbscan, math,asyncio

from data_structures import Chunk , Cluster, Post
from ChunkingService.Synthesize.topic_labeling import label_clusters
from ChunkingService.Synthesize.extract_clusters import build_entity_profile

# INTERNAL
def estimate_min_cluster_size(n_chunks):
    return max(
        2,
        min(
            10,
            round(math.sqrt(n_chunks))
        )
    )






# API EXPOSED
async def cluster_chunks(
    chunks: list[Chunk] |list[Post],
    metric: str = "euclidean"
) -> list[Cluster]:

    if not chunks:
        return []

    X = np.array(
        [chunk.chunk_embedding if isinstance(chunk, Chunk) else chunk.post_embedding for chunk in chunks],
        dtype=np.float32
    )
    await asyncio.sleep(0)
    min_cluster_size = estimate_min_cluster_size(len(chunks))

    print(f"Clustering {len(chunks)} chunks...")
    print(f"min_cluster_size = {min_cluster_size}")
    print(f"Embedding dimension: {X.shape[1]}")
    await asyncio.sleep(0)
    clusterer = hdbscan.HDBSCAN(
        min_cluster_size=min_cluster_size,
        metric=metric,
        prediction_data=False,
        min_samples = max(1, min_cluster_size // 2)
    )
    await asyncio.sleep(0)

    labels = clusterer.fit_predict(X)

    clusters: dict[int, list[Chunk] |list [Post]] = {}

    for chunk, label in zip(chunks, labels):
        await asyncio.sleep(0)
        clusters.setdefault(label, []).append(chunk)

    print("\nCluster summary:")
    print(f"Number of clusters: {len(clusters) - (1 if -1 in clusters else 0)}")
    print(f"Noise chunks: {len(clusters.get(-1, []))}")

    result = []
    clusters.pop(-1, None) 
    for cluster_id, cluster_chunks in clusters.items():

        centroid = np.mean(
            [chunk.chunk_embedding if isinstance(chunk, Chunk) else chunk.post_embedding for chunk in cluster_chunks],
            axis=0
        ).round(4).tolist()

        result.append(
            Cluster(
                id=int(cluster_id),
                centroid_embedding=centroid,
                chunks=cluster_chunks,
                entity_profile=build_entity_profile(cluster_chunks),
                label=None
            )
        )
        await asyncio.sleep(0)
    return result


