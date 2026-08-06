from data_structures import Post, Source, Entity
from typing import List, Tuple, Optional
from load_cache import cache_helpers
from ChunkingService.chunk_extractor.fetch_articles import db_api
from EntityService.load import get_entity


def get_posts(
    source: Source,
    start_index: int = 0,
    page_size: int = 20
) -> dict:
    conn, cur = db_api.open_db()
    
    try:
        # Get total count
        cur.execute("""
            SELECT COUNT(*)
            FROM documents d
            JOIN sources s ON s.id = d.source_id
            WHERE s.type = %s AND s.profile_name = %s
        """, (source.type, source.identifier))
        
        total = cur.fetchone()[0]
        
        # Get paginated posts
        cur.execute("""
            SELECT 
                d.document_key,
                d.title,
                d.author,
                d.content,
                d.published_at,
                d.created_at,
                d.updated_at,
                d.content_hash,
                s.type as source_type
            FROM documents d
            JOIN sources s ON s.id = d.source_id
            WHERE s.type = %s AND s.profile_name = %s
            ORDER BY d.published_at DESC
            LIMIT %s OFFSET %s
        """, (source.type, source.identifier, page_size, start_index))
        
        rows = cur.fetchall()
        
        # Convert to Post objects
        posts = []
        for row in rows:
            post = Post(
                document_key=row[0],
                title=row[1],
                author=row[2],
                content=row[3],
                published_at=row[4].isoformat() if row[4] else None,
                created_at=row[5].isoformat() if row[5] else None,
                updated_at=row[6].isoformat() if row[6] else None,
                content_hash=row[7],
                source=row[8]
            )
            posts.append(post)
        return {
            "posts": posts,
            "total": total,
            "has_more": start_index + len(posts) < total
        }
        
    finally:
        db_api.close_db(conn, cur)






def search_posts(entity: Entity | str, search_item: str) -> List[Post]:
    if isinstance(entity , str):
        entity = get_entity(entity)
    conn, cur = db_api.open_db()
    
    try:
        # Get all source IDs for this entity
        cur.execute("""
            SELECT UNNEST(source_ids) 
            FROM entities 
            WHERE name = %s
        """, (entity.name,))
        
        source_ids = [row[0] for row in cur.fetchall()]
        
        if not source_ids:
            return []
        
        # Search in documents with these source_ids
        cur.execute("""
            SELECT 
                d.document_key,
                d.title,
                d.author,
                d.content,
                d.published_at,
                d.created_at,
                d.updated_at,
                d.content_hash,
                s.type as source_type
            FROM documents d
            JOIN sources s ON s.id = d.source_id
            WHERE d.source_id = ANY(%s)
                AND (
                    d.title ILIKE %s 
                    OR d.content ILIKE %s
                )
            ORDER BY d.published_at DESC
        """, (source_ids, f'%{search_item}%', f'%{search_item}%'))
        
        rows = cur.fetchall()
        
        posts = []
        for row in rows:
            post = Post(
                document_key=row[0],
                title=row[1],
                author=row[2],
                content=row[3],
                published_at=row[4].isoformat() if row[4] else None,
                created_at=row[5].isoformat() if row[5] else None,
                updated_at=row[6].isoformat() if row[6] else None,
                content_hash=row[7],
                source=row[8]
            )
            posts.append(post)
        
        return posts
        
    finally:
        db_api.close_db(conn, cur)




