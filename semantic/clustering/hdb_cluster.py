import numpy as np
import hdbscan, math

from data_structures import Chunk , Cluster
from Synthesize.topic_labeling import label_clusters
from Synthesize.extract_clusters import build_entity_profile

# INTERNAL
def estimate_min_cluster_size(n_chunks):
    """
    Estimate HDBSCAN minimum cluster size based only on dataset size.
    """

    estimation = round(math.sqrt(n_chunks))

    return max(
        2,
        min(
            int(0.1 * n_chunks),
            estimation
        )
    ) #dont let it surpass 10% of chunk count but also cant go below 2 chunks in total






# API EXPOSED
def cluster_chunks(
    chunks: list[Chunk],
    metric: str = "euclidean"
) -> list[Cluster]:

    if not chunks:
        return []

    X = np.array(
        [chunk.chunk_embedding for chunk in chunks],
        dtype=np.float32
    )

    min_cluster_size = estimate_min_cluster_size(len(chunks))

    print(f"Clustering {len(chunks)} chunks...")
    print(f"min_cluster_size = {min_cluster_size}")
    print(f"Embedding dimension: {X.shape[1]}")

    clusterer = hdbscan.HDBSCAN(
        min_cluster_size=min_cluster_size,
        metric=metric,
        prediction_data=False
    )

    labels = clusterer.fit_predict(X)

    clusters: dict[int, list[Chunk]] = {}

    for chunk, label in zip(chunks, labels):
        clusters.setdefault(label, []).append(chunk)

    print("\nCluster summary:")
    print(f"Number of clusters: {len(clusters) - (1 if -1 in clusters else 0)}")
    print(f"Noise chunks: {len(clusters.get(-1, []))}")

    result = []

    for cluster_id, cluster_chunks in clusters.items():

        centroid = np.mean(
            [chunk.chunk_embedding for chunk in cluster_chunks],
            axis=0
        ).tolist()

        result.append(
            Cluster(
                id=int(cluster_id),
                centroid_embedding=centroid,
                chunks=cluster_chunks,
                entity_profile=build_entity_profile(cluster_chunks),
                label=None
            )
        )
    label_clusters(result)
    return result


