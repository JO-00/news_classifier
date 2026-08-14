from typing import List, Dict
import numpy as np
from data_structures import *

# INTERNAL
def cosine_distance(a: list[float], b: list[float]) -> float:
    a = np.array(a)
    b = np.array(b)

    denom = (np.linalg.norm(a) * np.linalg.norm(b))
    if denom == 0:
        return 1.0

    return 1 - np.dot(a, b) / denom # cos distance = 1 - cos similarity


# -----------------------------
# Core selection (20 percentile)
# -----------------------------
def select_core_chunks(
    chunks: List[Chunk],
    article: Article,
    percentile: float = 20.0
) -> List[Chunk]:


    #given each article's chunk embedding , we compare it to the main article embedding via cos distance

    if not chunks:
        return []

    # compute distances to article embedding
    scored : list[tuple[Chunk , float]] = []
    for c in chunks:
        dist = cosine_distance(c.chunk_embedding, article.article_embedding)
        scored.append((c, dist))

    # sort by closeness (smallest distance first)
    scored.sort(key=lambda x: x[1])

    # extract distances
    dist_values = np.array([d for _, d in scored])

    # compute percentile threshold
    threshold = np.percentile(dist_values, percentile)

    # select core chunks
    core_chunks = [c for c, d in scored if d <= threshold]

    return core_chunks


# -----------------------------
# Pipeline over all articles
# -----------------------------
async def build_core_corpus(
    articles_to_chunks: Dict[int, List[Chunk]],
    articles: Dict[int, Article],
    percentile: float = 20.0
) -> List[Chunk]:

    core_corpus = []

    for article_id, chunks in articles_to_chunks.items():
        article = articles[article_id]

        core_chunks = select_core_chunks(
            chunks=chunks,
            article=article,
            percentile=percentile
        )

        core_corpus.extend(core_chunks)
    print(f"number of all chunks = {len(core_corpus)}")
    return core_corpus
