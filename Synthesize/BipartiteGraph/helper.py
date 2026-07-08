from data_structures import Chunk
import networkx as nx
import numpy as np


def add_jaccard_edges(
    graph: nx.Graph,
    hdbscan_clusters: dict[int, list[Chunk]],
    bow_clusters: dict[int, list[Chunk]],
    percentile: float = 75
):
    """
    Creates weighted edges between HDBSCAN and BOW clusters.

    Edges are filtered dynamically using a Jaccard percentile threshold.
    """

    def jaccard_similarity(set_a: set, set_b: set):

        union = set_a | set_b

        if not union:
            return 0.0

        intersection = set_a & set_b

        return len(intersection) / len(union)


    # Store all possible edges first
    candidate_edges = []

    for hdb_id, hdb_chunks in hdbscan_clusters.items():

        hdb_set = chunks_to_set(hdb_chunks)

        for bow_id, bow_chunks in bow_clusters.items():

            bow_set = chunks_to_set(bow_chunks)

            score = jaccard_similarity(
                hdb_set,
                bow_set
            )

            if score > 0:
                candidate_edges.append(
                    (
                        ("hdb", hdb_id),
                        ("bow", bow_id),
                        score
                    )
                )


    # No edges
    if not candidate_edges:
        return


    scores = [
        edge[2]
        for edge in candidate_edges
    ]


    threshold = np.percentile(
        scores,
        percentile
    )

    print(
        f"Jaccard threshold ({percentile}th percentile): {threshold:.3f}"
    )


    # Add only strong edges
    for node_a, node_b, score in candidate_edges:

        if score >= threshold:

            graph.add_edge(
                node_a,
                node_b,
                weight=float(score)
            )



            
def chunks_to_set(
    chunks: list[Chunk]
):
    """
    Converts chunks into a comparable set.
    since we know that for everychunk (article_id, chunk_id) is unique
    its enough to track down that pair to compare chunks
    """

    return {
        (
            chunk.article_id,
            chunk.chunk_id
        )
        for chunk in chunks
    }