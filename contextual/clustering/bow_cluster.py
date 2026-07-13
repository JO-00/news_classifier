from data_structures import Chunk , Cluster

from rank_bm25 import BM25Okapi
import networkx as nx
from Synthesize.extract_clusters import build_entity_profile

import spacy
import numpy as np

nlp = spacy.load("en_core_web_sm")
NER_WHITELIST = {"PERSON","ORG","GPE","LOC","PRODUCT","EVENT","WORK_OF_ART","LAW","FAC","NORP"}

def tokenize(text: str) -> list[str]:
    
    doc = nlp(text)

    tokens = []

    for ent in doc.ents:
        if ent.label_ in NER_WHITELIST:
            tokens.append(ent.text.lower())

    return tokens


#INTERNAL
def build_similarity_graph(
    chunks: list[Chunk],
    documents,
    percentile: float = 85
):
    bm25 = BM25Okapi(documents)
    graph = nx.Graph()

    # Add nodes
    for i in range(len(chunks)):
        graph.add_node(i)

    all_scores = []

    # First pass: collect similarity distribution
    similarity_matrix = []

    for i, doc in enumerate(documents):

        scores = bm25.get_scores(doc)

        similarity_matrix.append(scores)

        for j, score in enumerate(scores):
            if i != j and score > 0:
                all_scores.append(score)


    if not all_scores:
        return graph


    # Dynamic threshold
    threshold = np.percentile(
        all_scores,
        percentile
    )

    print(f"Dynamic BM25 threshold: {threshold:.3f}")


    # Second pass: build graph
    for i, scores in enumerate(similarity_matrix):

        for j, score in enumerate(scores):

            if i == j:
                continue

            if score >= threshold:
                graph.add_edge(
                    i,
                    j,
                    weight=float(score)
                )

    return graph


def visualize_graph(graph,chunks):
    print("Nodes:", graph.nodes())
    print("Edges:")
    for node in graph.nodes():
        chunk = chunks[node]

        print("\n================")
        print("NODE:", node)
        print(f"text_length : {len(chunk.chunk_text.split(" "))}")
        print(
            chunk.chunk_text[:500]
            .replace("\n", " ")
            )
    for u, v, data in graph.edges(data=True):
        print(f"{u} <--> {v} | weight={data['weight']:.3f}")





#API EXPOSED
def cluster_chunks(
    chunks: list[Chunk],
    similarity_threshold: float = 0.35
) -> list[Cluster]:

    if not chunks:
        return []

    documents = [
        tokenize(chunk.chunk_text)
        for chunk in chunks
    ]

    graph = build_similarity_graph(
        chunks,
        documents,
        similarity_threshold
    )

    result = []

    for cluster_id, component in enumerate(nx.connected_components(graph)):

        cluster_chunks = [
            chunks[idx]
            for idx in component
        ]

        centroid = np.mean(
            [chunk.chunk_embedding for chunk in cluster_chunks],
            axis=0
        ).tolist()

        result.append(
            Cluster(
                id=cluster_id,
                centroid_embedding=centroid,
                chunks=cluster_chunks,
                entity_profile=build_entity_profile(cluster_chunks),
                label=None
            )
        )

    return result