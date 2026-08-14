from ChunkingService.chunk_extractor.fetch_articles.file_loader import fetch_articles
from pydantic import BaseModel
from data_structures import Chunk,Article
from ChunkingService.semantic.chunks.embedding_model import embed_batch
from tools import get_config
import asyncio


configs = get_config()

# INTERNAL
def slice_article(article: Article) -> list[Chunk]:
    text = article.article_text

    raw_paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]

    paragraphs = []

    # Split paragraphs that are larger than max chunk size
    for p in raw_paragraphs:
        words = p.split()

        if len(words) <= configs['max_word_count_per_chunk']:
            paragraphs.append(p)
        else:
            for i in range(
                0,
                len(words),
                configs['max_word_count_per_chunk']
            ):
                paragraphs.append(
                    " ".join(
                        words[i:i + configs['max_word_count_per_chunk']]
                    )
                )

    chunks = []
    current_chunk = []
    start_pos = 0
    chunk_id = 0

    def word_count(txt):
        return len(txt.split())

    i = 0
    while i < len(paragraphs):
        p = paragraphs[i]

        if not current_chunk:
            start_pos = text.find(p)

        current_chunk.append(p)

        candidate_text = "\n\n".join(current_chunk)
        current_word_count = word_count(candidate_text)

        if current_word_count >= configs['min_word_count_per_chunk']:
            end_pos = start_pos + len(candidate_text)

            chunks.append(
                Chunk(
                    chunk_id=chunk_id,
                    chunk_text=candidate_text,
                    chunk_embedding=[],
                    article_id=article.article_id,
                    position=(start_pos, end_pos)
                )
            )

            chunk_id += 1
            current_chunk = []

        i += 1

    # flush remaining
    if current_chunk:
        candidate_text = "\n\n".join(current_chunk)
        start_pos = text.find(candidate_text)
        end_pos = start_pos + len(candidate_text)

        chunks.append(
            Chunk(
                chunk_id=chunk_id,
                chunk_text=candidate_text,
                chunk_embedding=[],
                article_id=article.article_id,
                position=(start_pos, end_pos)
            )
        )

    return chunks


# INTERNAL
async def fill_embeddings(all_chunks : list[Chunk],articles : list[Article]):
    print(f"\nGenerating embeddings for {len(all_chunks)} chunks...")
    chunk_texts = [chunk.chunk_text for chunk in all_chunks]
    chunk_embeddings = await embed_batch(chunk_texts)
    
    # Assign chunk embeddings back to chunks
    for chunk, embedding in zip(all_chunks, chunk_embeddings):
        chunk.chunk_embedding = embedding
    await asyncio.sleep(0)
    # Batch embed all article texts
    print(f"Generating embeddings for {len(articles)} articles...")
    article_texts = [article.article_text for article in articles]
    article_embeddings = await embed_batch(article_texts)
    
    # Assign article embeddings back to articles
    for article, embedding in zip(articles, article_embeddings):
        article.article_embedding = embedding
    
    print(f"\nDone! Embedded {len(all_chunks)} chunks and {len(articles)} articles")
    


# INTERNAL
def generate_metrics(articles,total_chunks,article_chunks):
    print("\n" + "="*50)
    print(f"SUMMARY:")
    print(f"  Total articles: {len(articles)}")
    print(f"  Total chunks: {total_chunks}")
    
    if articles:
        avg_chunks = total_chunks / len(articles)
        print(f"  Average chunks per article: {avg_chunks:.1f}")
        
        # Find min and max chunks
        chunk_counts = [len(chunks) for chunks in article_chunks.values()]
        print(f"  Min chunks per article: {min(chunk_counts)}")
        print(f"  Max chunks per article: {max(chunk_counts)}")





# EXPOSED API
async def fetch_chunks() -> tuple[
                            dict[int,Article]
                            ,dict[int,list[Chunk]]
                        ]:
    
    articles = fetch_articles()
    if len(articles) == 0:
        print("No new articles seen")
        return {},{}
    article_chunks = {} # article_id mapped to a list of Chunk objects
    all_chunks = []
    total_chunks = 0
    
    # Loop through each article and slice into chunks
    for article in articles.values():
        chunks = slice_article(article)
        article_chunks[article.article_id] = chunks
        all_chunks.extend(chunks)
        total_chunks += len(chunks)
        print(f"Article {article.article_id}: {len(chunks)} chunks")
    
    if not all_chunks:
        print("No chunks to embed")
        return article_chunks
    
    await fill_embeddings(all_chunks,articles.values())
    generate_metrics(articles,total_chunks,article_chunks)
    
    return articles , article_chunks


