from Synthesize.BipartiteGraph.bipartite_graph import build_bipartite_graph

import networkx as nx
from networkx.algorithms.community import louvain_communities
from networkx.algorithms.community import louvain_communities

from Synthesize.BipartiteGraph.bipartite_graph import build_bipartite_graph


def detect_macro_clusters(
    hdbscan_clusters,
    bow_clusters,
) -> dict[int, list]:
    """
    Returns the final consensus clusters.

    Each returned cluster is the union of all chunks contained
    in the HDBSCAN/BOW clusters that belong to the same community.
    """

    graph = build_bipartite_graph(
        hdbscan_clusters,
        bow_clusters
    )

    communities = louvain_communities(
        graph,
        weight="weight",
        seed=42
    )

    macro_clusters = {}

    for community_id, community in enumerate(communities):

        # Use a dict to remove duplicates while preserving order
        unique_chunks = {}

        for node_type, cluster_id in community:

            if node_type == "hdb":
                clusters = hdbscan_clusters
            else:
                clusters = bow_clusters

            for chunk in clusters[cluster_id]:
                unique_chunks[(chunk.article_id, chunk.chunk_id)] = chunk

        macro_clusters[community_id] = list(unique_chunks.values())

    return macro_clusters