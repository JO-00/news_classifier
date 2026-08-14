import numpy as np
from networkx.algorithms.community import louvain_communities
from networkx.algorithms.community import louvain_communities
from data_structures import Cluster , Chunk, Post
from ChunkingService.semantic.chunks import embedding_model
from ChunkingService.Synthesize.BipartiteGraph.bipartite_graph import build_bipartite_graph
import spacy,asyncio, regex as re
def compute_centroid (cluster_chunks : list[Cluster]) :
    return np.mean(
                [chunk.chunk_embedding if isinstance(chunk,Chunk) else chunk.post_embedding for chunk in cluster_chunks],
                axis=0
            ).round(4).tolist()

from collections import defaultdict

NER_WHITELIST = {
    "PERSON",
    "ORG",
    "GPE",
    "LOC",
    "PRODUCT",
    "EVENT",
    "WORK_OF_ART",
    "LAW",
    "FAC",
    "NORP"
}

nlp = spacy.load("en_core_web_lg")

def normalize_entity(text: str) -> str:

    text = text.strip()

    text = text.strip(" '\".,:;()[]")

    text = re.sub(r"[’']s$", "", text)

    text = " ".join(text.split())

    return text


def build_entity_profile(
    chunks: list[Chunk] | list [Post]
) -> dict[str, dict[str, float]]:

    entity_counts = defaultdict(lambda: defaultdict(int))

    for chunk in chunks:

        doc = nlp(chunk.chunk_text if isinstance(chunk,Chunk) else f"{chunk.title} {chunk.content}")

        for ent in doc.ents:

            if ent.label_ not in NER_WHITELIST:
                continue

            entity = normalize_entity(ent.text)

            if len(entity) < 2:
                continue

            entity_counts[ent.label_][entity] += 1


    return {
        entity_type: {
            entity: round(count / sum(entities.values()), 4)
            for entity, count in entities.items()
        }
        for entity_type, entities in entity_counts.items()
    }

#INTERNAL
def correct_clusters(
    hdbscan_clusters: list[Cluster],
    bow_clusters: list[Cluster]
) -> tuple[list[Cluster], list[Cluster]]:

    # Remove HDBSCAN noise
    hdbscan_clusters = [
        cluster for cluster in hdbscan_clusters
        if cluster.id != -1
    ]

    # If HDBSCAN found nothing useful,
    # keep BOW as the only available perspective
    if not hdbscan_clusters:
        return [], bow_clusters

    # Remove giant BOW clusters that dominate the whole dataset
    total_chunks = sum(len(c.chunks) for c in bow_clusters)

    if total_chunks > 0:
        bow_clusters = [
            cluster
            for cluster in bow_clusters
            if len(cluster.chunks) / total_chunks < 0.7
        ]

    return hdbscan_clusters, bow_clusters


#EXTERNAL API
async def detect_macro_clusters(
    hdbscan_clusters: list[Cluster],
    bow_clusters: list[Cluster],
) -> list[Cluster]:

    hdbscan_clusters, bow_clusters = correct_clusters(
        hdbscan_clusters,
        bow_clusters
    )

    # If no HDBSCAN clusters exist, aggregation is impossible
    # because the graph has only one side
    if not hdbscan_clusters:
        return [
            Cluster(
                id=i,
                chunks=cluster.chunks,
                centroid_embedding=cluster.centroid_embedding,
                entity_profile=cluster.entity_profile,
                label=None
            )
            for i, cluster in enumerate(bow_clusters)
        ]
    await asyncio.sleep(0)
    # Build lookup tables because cluster.id is not necessarily the list index
    hdb_map = {
        cluster.id: cluster
        for cluster in hdbscan_clusters
    }

    bow_map = {
        cluster.id: cluster
        for cluster in bow_clusters
    }

    graph = build_bipartite_graph(
        hdbscan_clusters,
        bow_clusters
    )
    await asyncio.sleep(0)

    communities = louvain_communities(
        graph,
        weight="weight",
        seed=42
    )
    await asyncio.sleep(0)

    result = []

    for community_id, community in enumerate(communities):

        unique_chunks = set()

        for node_type, cluster_id in community:

            cluster = (
                hdb_map.get(cluster_id)
                if node_type == "hdb"
                else bow_map.get(cluster_id)
            )

            # safety in case a filtered cluster disappeared
            if cluster is None:
                continue

            unique_chunks.update(cluster.chunks)

        chunks = list(unique_chunks)

        if not chunks:
            continue

        result.append(
            Cluster(
                id=community_id,
                chunks=chunks,
                centroid_embedding=compute_centroid(chunks),
                entity_profile=build_entity_profile(chunks),
                label=None
            )
        )
        await asyncio.sleep(0)

    return result


