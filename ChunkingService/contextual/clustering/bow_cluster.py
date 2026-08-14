from data_structures import Chunk , Cluster, Post

from rank_bm25 import BM25Okapi
import networkx as nx
from ChunkingService.Synthesize.extract_clusters import build_entity_profile

import spacy,asyncio
import numpy as np

nlp = spacy.load("en_core_web_lg")
NER_WHITELIST = {
    "PERSON",
    "ORG",
    "PRODUCT",
    "EVENT",
    "GPE"
}

def choose_percentile(num_chunks, num_clusters):
    ratio = num_clusters / num_chunks

    if ratio > 0.5:
        return 50      # very fragmented
    elif ratio > 0.3:
        return 65      # fragmented
    elif ratio < 0.05:
        return 90      # too merged
    else:
        return 80 #default

async def tokenize(text: str) -> list[str]:
    doc = nlp(text)

    tokens = []

    # normal words
    for token in doc:
        await asyncio.sleep(0)
        if (
            not token.is_stop
            and token.is_alpha
            and len(token.text) > 2
        ):
            tokens.append(token.lemma_.lower())

    # named entities (weighted and matter more)
    for ent in doc.ents:
        if ent.label_ in NER_WHITELIST:
            tokens.extend([ent.text.lower()] * 2)

    return tokens


#INTERNAL
async def build_similarity_graph(
    chunks: list[Chunk] | list[Post],
    documents,
    percentile: float = 85
):
    bm25 = BM25Okapi(documents)
    graph = nx.Graph()

    for i in range(len(chunks)):
        graph.add_node(i)

    similarity_matrix = []
    all_scores = []

    for i, doc in enumerate(documents):
        scores = bm25.get_scores(doc)
        similarity_matrix.append(scores)

        for j, score in enumerate(scores):
            if i != j and score > 0:
                all_scores.append(score)

    if not all_scores:
        return graph

    threshold = np.percentile(all_scores, percentile)

    print(
        f"BM25 percentile={percentile} | "
        f"threshold={threshold:.3f}"
    )

    for i, scores in enumerate(similarity_matrix):
        for j, score in enumerate(scores):

            if i == j:
                continue
            await asyncio.sleep(0)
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
async def cluster_chunks(
    chunks: list[Chunk] | list[Post],
    percentile: float = 80
) -> list[Cluster]:

    if not chunks:
        return []
    documents = [
        await tokenize(
            chunk.chunk_text if isinstance(chunk, Chunk)
            else f"{chunk.title} {chunk.content}"
        )
        for chunk in chunks
    ]

    await asyncio.sleep(0)
    # First attempt
    graph = await build_similarity_graph(
        chunks,
        documents,
        percentile
    )

    components = list(nx.connected_components(graph))

    # Decide if percentile needs adjustment
    new_percentile = choose_percentile(
        len(chunks),
        len(components)
    )

    if new_percentile != percentile:
        print(
            f"Adjusting BM25 percentile: "
            f"{percentile} -> {new_percentile}"
        )

        graph = await build_similarity_graph(
            chunks,
            documents,
            new_percentile
        )

        components = list(nx.connected_components(graph))

    result = []

    for cluster_id, component in enumerate(components):

        cluster_chunks = [
            chunks[idx]
            for idx in component
        ]

        centroid = np.mean(
            [chunk.chunk_embedding if isinstance(chunk, Chunk) else chunk.post_embedding for chunk in cluster_chunks ],
            axis=0
        ).round(4).tolist()

        result.append(
            Cluster(
                id=cluster_id,
                centroid_embedding=centroid,
                chunks=cluster_chunks,
                entity_profile=build_entity_profile(cluster_chunks),
                label=None
            )
        )
        await asyncio.sleep(0)

    return result

