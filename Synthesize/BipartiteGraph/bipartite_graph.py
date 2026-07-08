import networkx as nx

from data_structures import Chunk
from Synthesize.BipartiteGraph import helper

#EXPOSED API
def build_bipartite_graph(
    hdbscan_clusters: dict[int, list[Chunk]],
    bow_clusters: dict[int, list[Chunk]]
):
    """
    Builds a weighted bipartite graph between HDBSCAN and BOW clusters.

    Nodes:
        ("hdb", cluster_id)
        ("bow", cluster_id)

    Edge weight:
        Jaccard similarity between cluster chunk sets
    """

    graph = nx.Graph()

    add_cluster_nodes(
        graph,
        hdbscan_clusters,
        bow_clusters
    )

    helper.add_jaccard_edges(
        graph,
        hdbscan_clusters,
        bow_clusters
    )

    return graph


#INTERNAL
def add_cluster_nodes(
    graph: nx.Graph,
    hdbscan_clusters: dict[int, list[Chunk]],
    bow_clusters: dict[int, list[Chunk]]
):
    
    #   adds HDBSCAN and BOW clusters as separate node types cuz bipartite graph
    

    for cluster_id in hdbscan_clusters:
        graph.add_node(
            ("hdb", cluster_id),
            cluster_type="hdbscan"
        )

    for cluster_id in bow_clusters:
        graph.add_node(
            ("bow", cluster_id),
            cluster_type="bow"
        )







