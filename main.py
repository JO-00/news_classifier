from data_structures import *
from load_cache.cache import load_clusters
from Synthesize.BipartiteGraph.bipartite_graph import build_bipartite_graph



debug = input("Would you like to see the clusters [YES/NO] = ")
refresh = input("Would you like to load clusters from cache for speed [YES/NO] = ") == "YES"


hdbscan_clusters, bow_clusters = load_clusters(refresh = refresh)



def visualize_clusters(clusters):
    for cluster_id , chunks in clusters.items():
        print(cluster_id, len(chunks))
        print("\n==========")
        print("CLUSTER", cluster_id)
        for i,chunk in enumerate(chunks):
            print(
            f"Article {chunk.article_id}\nChunk {chunk.chunk_id}:\nChunk words {len(chunk.chunk_text.split(' '))} : \n",
            chunk.chunk_text[:500].replace("\n", " ")
        )

if debug == "YES":
    print("\n\n\nBOW CLUSTERS\n\n\n")
    visualize_clusters(bow_clusters)
    print("\n\n\nHDBSCAN CLUSTERS\n\n\n")
    visualize_clusters(hdbscan_clusters)
    

graph = build_bipartite_graph(
    hdbscan_clusters,
    bow_clusters
)


for u, v, data in graph.edges(data=True):
    print(
        u,
        "<-->",
        v,
        "weight=",
        data["weight"]
    )









