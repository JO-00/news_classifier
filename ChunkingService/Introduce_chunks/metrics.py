from data_structures import Chunk , Cluster, Post
from ChunkingService.semantic.chunks.chunk_relevance import cosine_distance


def calculate_closeness(
    chunk : Chunk | Post ,
    clusters : list[Cluster]
) -> dict[int , float]:

    distances = {}
    for cluster in clusters:
        distances[cluster.id] = 1- cosine_distance(a = cluster.centroid_embedding , b = chunk.chunk_embedding if type(chunk) == Chunk else chunk.post_embedding)
    return distances












