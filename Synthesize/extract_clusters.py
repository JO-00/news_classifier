import numpy as np
from networkx.algorithms.community import louvain_communities
from networkx.algorithms.community import louvain_communities
from data_structures import Cluster , Chunk
from semantic.chunks import embedding_model
from Synthesize.BipartiteGraph.bipartite_graph import build_bipartite_graph
import spacy, regex as re
def compute_centroid (cluster_chunks : list[Cluster]) :
    return np.mean(
                [chunk.chunk_embedding for chunk in cluster_chunks],
                axis=0
            ).tolist()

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
    chunks: list[Chunk]
) -> dict[str, dict[str, float]]:

    entity_counts = defaultdict(lambda: defaultdict(int))

    for chunk in chunks:

        doc = nlp(chunk.chunk_text)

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



def detect_macro_clusters(
    hdbscan_clusters: list[Cluster],
    bow_clusters: list[Cluster],
) -> list[Cluster]:

    graph = build_bipartite_graph(
        hdbscan_clusters,
        bow_clusters
    )

    communities = louvain_communities(
        graph,
        weight="weight",
        seed=42
    )

    result = []

    for community_id, community in enumerate(communities):

        unique_chunks = {}

        for node_type, cluster_id in community:

            clusters = (
                hdbscan_clusters
                if node_type == "hdb"
                else bow_clusters
            )

            for chunk in clusters[cluster_id].chunks:
                unique_chunks[
                    (chunk.article_id, chunk.chunk_id)
                ] = chunk


        chunks = list(unique_chunks.values())

        result.append(
            Cluster(
                id=community_id,
                chunks=chunks,
                centroid_embedding=compute_centroid(chunks),
                entity_profile=build_entity_profile(chunks),
                label=None
            )
        )

    return result