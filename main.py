from data_structures import *
from load_cache.cache import load_clusters


debug = "YES" #input("Would you like to see the clusters [YES/NO] = ")


hdbscan_clusters, bow_clusters, agg_clusters= load_clusters()



def visualize_clusters(clusters : list[Cluster]) -> str:
    output = ""
    for cluster in clusters:
        output += f"\n\n=======\nCLUSTER {cluster.id}\nlabel : {cluster.label}\n=======\ncentroid_embedding = {cluster.centroid_embedding}\n"
        for chunk in cluster.chunks :
            output += f"chunk {chunk.chunk_id}\n{chunk.chunk_text}"
        output += f"\n\n=======\nNER entities for cluster\n=======\n\n{cluster.entity_profile}"
    return output
    

STATE = "level2"

if debug == "YES":
    
    with open(f"bow_{STATE}_output.txt", "wb") as f:
        f.write(visualize_clusters(bow_clusters).encode())

    with open(f"hdb_{STATE}_output.txt", "wb") as f:
        f.write(visualize_clusters(hdbscan_clusters).encode())

    with open(f"agg_{STATE}_output.txt", "wb") as f:
        f.write(visualize_clusters(agg_clusters).encode())













