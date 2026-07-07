import numpy as np
import hdbscan, math

from data_structures import Chunk

# INTERNAL
def estimate_min_cluster_size(n_chunks , n_articles):
    '''
    given n_chunks and n_articles, we calculate estimation and make sure its bounded
    '''
    estimation = round(math.sqrt(n_chunks)/2 + math.log2(n_articles))

    return max(2, min( int(0.1 * n_chunks), estimation ) ) #dont let it surpass 10% of chunk count but also cant go below 2 chunks in total






# API EXPOSED
def cluster_chunks(
    chunks: list[Chunk],
    number_of_articles : int ,
    metric: str = "euclidean"
) -> dict[int, list[Chunk]]:

    if not chunks:
        return {}

    # Extract embeddings
    X = np.array(
        [chunk.chunk_embedding for chunk in chunks],
        dtype=np.float32
    )

    min_cluster_size = estimate_min_cluster_size(len(chunks) , number_of_articles)

    print(f"Clustering {len(chunks)} chunks...")
    print(f"min_cluster_size = {min_cluster_size}")
    print(f"Embedding dimension: {X.shape[1]}")

    clusterer = hdbscan.HDBSCAN(
        min_cluster_size=min_cluster_size,
        metric=metric,
        prediction_data=False
    )

    labels = clusterer.fit_predict(X)

    clusters = {}

    for chunk, label in zip(chunks, labels):
        if label not in clusters:
            clusters[label] = []

        clusters[label].append(chunk)

    print("\nCluster summary:")
    print(f"Number of clusters: {len(clusters)- (1 if -1 in clusters else 0)}")
    print(f"Noise chunks: {len(clusters.get(-1, []))}")

    return clusters