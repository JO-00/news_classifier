from ChunkingService.chunk_extractor.fetch_articles import db_api
from data_structures import Post , Entity
from ChunkingService.semantic.chunks.embedding_model import embed_batch
import asyncio



async def get_all_posts() -> list[Post]:
    _,cur = db_api.open_db()
    await asyncio.sleep(0)
    cur.execute("SELECT docs.* , s.type FROM DOCUMENTS docs JOIN sources s ON s.id = docs.source_id;")
    docs = cur.fetchall()
    columns = [desc[0] for desc in cur.description]

    posts = [
        Post(
            document_key=doc[columns.index('document_key')],
            title=doc[columns.index('title')],
            author=doc[columns.index('author')],
            content=doc[columns.index('content')],
            published_at=str(doc[columns.index('published_at')]),
            created_at=str(doc[columns.index('created_at')]),
            updated_at=str(doc[columns.index('updated_at')]),
            content_hash=doc[columns.index('content_hash')],
            source=doc[columns.index('type')]
        )
        for doc in docs
    ]
    embeddings = await embed_batch([f"{post.title} {post.content}" for post in posts])
    await asyncio.sleep(0)
    for post, embedding in zip(posts, embeddings):
        post.post_embedding = embedding
    return posts



async def get_buckets_of_posts(posts : list[Post] , entities: list[Entity]) -> dict[Entity, list[Post]]:
    await asyncio.sleep(0)
    return {
        entity: [
            post for post in posts
            if any(post.source == source.type and post.author == source.identifier for source in entity.sources)
        ]
        for entity in entities
    }

