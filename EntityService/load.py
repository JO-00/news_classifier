from ChunkingService.chunk_extractor.fetch_articles import db_api
from data_structures import Source , Entity
from EntityService.ScrapeAPI import send_scrape_task_and_wait
from typing import Optional
import shutil,os

def load_entities() -> list[Entity]:
    conn, cur = db_api.open_db()
    
    cur.execute("""
        SELECT e.name, e.source_ids, 
               array_agg(s.type) as types, 
               array_agg(s.profile_name) as identifiers
        FROM entities e
        LEFT JOIN sources s ON s.id = ANY(e.source_ids)
        GROUP BY e.id, e.name, e.source_ids
    """)
    
    rows = cur.fetchall()
    entities = []
    
    for name, source_ids, types, identifiers in rows:
        sources = []
        if source_ids and types:
            # Convert PostgreSQL arrays to Python lists if needed
            if isinstance(types, str):
                # Remove curly braces and split by comma
                types = types.strip('{}').split(',')
            if isinstance(identifiers, str):
                identifiers = identifiers.strip('{}').split(',')
            
            # Handle case where types might be None or empty
            if types and identifiers:
                for i in range(len(types)):
                    if types[i] and identifiers[i]:
                        # Clean up any whitespace
                        source_type = types[i].strip()
                        profile_name = identifiers[i].strip()
                        sources.append(Source(
                            type=source_type,
                            identifier=profile_name
                        ))
        
        entities.append(Entity(name=name, sources=sources))
    
    db_api.close_db(conn, cur)
    return entities


def entity_exists(entity : Entity | str) -> bool:
    conn , cur = db_api.open_db()
    try:
        cur.execute("SELECT * FROM entities where name ILIKE %s", (f'{entity.name if isinstance(entity, Entity) else entity}',))
        return cur.fetchone() is not None
    except Exception as e:
        conn.rollback()
        raise e
    finally : 
        db_api.close_db(conn,cur)




def upsert_entity(entity: Entity) -> int: # int is the id
    # given an entity object, if it doesnt exist we insert it along with the sources related to it, if it does exist we simply update its sources in the database
    # we dont call the tsx here (through rabbitmq)
    conn, cur = db_api.open_db()
    
    try:
        cur.execute("SELECT id FROM entities WHERE name = %s", (entity.name,))
        existing = cur.fetchone()
        
        source_ids = []
        for source in entity.sources:
            # 🛑 Skip empty or invalid identifiers
            if not source.identifier or not source.identifier.strip():
                continue

            cur.execute(
                """
                INSERT INTO sources (type, profile_name) 
                VALUES (%s, %s) 
                ON CONFLICT (type, profile_name) DO UPDATE 
                SET type = EXCLUDED.type 
                RETURNING id
                """,
                (source.type.strip(), source.identifier.strip())
            )
            source_ids.append(cur.fetchone()[0])
        
        if existing:
            entity_id = existing[0]
            cur.execute(
                """
                UPDATE entities 
                SET source_ids = %s::int[] 
                WHERE id = %s
                RETURNING id
                """,
                (source_ids, entity_id)
            )
        else:
            cur.execute(
                """
                INSERT INTO entities (name, source_ids) 
                VALUES (%s, %s::int[]) 
                RETURNING id
                """,
                (entity.name, source_ids)
            )
            entity_id = cur.fetchone()[0]
        
        conn.commit()
        return entity_id
        
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        db_api.close_db(conn, cur)


# done testing
def check_on_entities(source_type: str) -> dict:
    """
    Check all entities of a given source type by triggering scraping.
    
    Args:
        source_type: The type of source (e.g., 'linkedin', 'facebook', 'rss', 'web_search')
    
    Returns:
        Dict containing the scraped articles from the database
    """
    # Step 1: Query all profile_names for the given source type
    conn, cur = db_api.open_db()
    cur.execute(
        "SELECT profile_name FROM sources WHERE type = %s",
        (source_type,)
    )
    rows = cur.fetchall()
    db_api.close_db(conn, cur)
    
    # Step 2: Extract targets from query results
    targets = [row[0] for row in rows if row[0] is not None]
    
    if not targets:
        return {"message": f"No profiles found for source type '{source_type}'", "articles": []}
    
    # Step 3: Call the scrape function (this blocks until scraping is done)
    print(f"Scraping {source_type}: {targets}")
    send_scrape_task_and_wait(source=source_type, targets=targets)
    
    # Step 4: Now that scraping is done, fetch the scraped data from DB
    conn, cur = db_api.open_db()
    cur.execute(
        """
        SELECT * FROM documents docs
        JOIN sources s ON s.id = docs.source_id
        WHERE s.type = %s
        ORDER BY docs.published_at DESC
        """,
        (source_type,)
    )
    articles = cur.fetchall()
    db_api.close_db(conn, cur)
    
    return {
        "source_type": source_type,
        "profiles_scraped": targets,
        "articles_found": len(articles),
        "articles": articles
    }

def get_entity(name: str) -> Optional[Entity]:
    """
    Fetch an entity by name from the database.
    
    Args:
        name: Entity name to look up
    
    Returns:
        Entity object if found, None otherwise
    """
    conn, cur = db_api.open_db()
    
    try:
        # Get entity and its sources
        cur.execute("""
            SELECT 
                e.name,
                e.source_ids,
                s.type,
                s.profile_name
            FROM entities e
            LEFT JOIN sources s ON s.id = ANY(e.source_ids)
            WHERE e.name = %s
        """, (name,))
        
        rows = cur.fetchall()
        
        if not rows:
            return None
        
        # Extract entity name and source_ids from first row
        entity_name = rows[0][0]
        source_ids = rows[0][1]
        
        # Build sources list from rows
        sources = []
        seen = set()  # To avoid duplicates if same source appears multiple times
        for row in rows:
            source_type = row[2]
            profile_name = row[3]
            
            if source_type and profile_name:
                source_key = (source_type, profile_name)
                if source_key not in seen:
                    seen.add(source_key)
                    sources.append(Source(
                        type=source_type,
                        identifier=profile_name
                    ))
        
        return Entity(name=entity_name, sources=sources)
        
    finally:
        db_api.close_db(conn, cur)


def delete_entity(entity: Entity) -> bool:
    """
    Delete an entity and all its related data from the database.
    
    Args:
        entity: Entity object to delete
    
    Returns:
        True if entity was deleted, False if it didn't exist
    """
    conn, cur = db_api.open_db()
    
    try:
        # Step 1: Delete documents referencing this entity's sources
        cur.execute("""
            DELETE FROM documents 
            WHERE source_id IN (
                SELECT UNNEST(source_ids) 
                FROM entities 
                WHERE name = %s
            )
        """, (entity.name,))
        
        # Step 2: Delete sources referenced by this entity
        cur.execute("""
            DELETE FROM sources 
            WHERE id IN (
                SELECT UNNEST(source_ids) 
                FROM entities 
                WHERE name = %s
            )
        """, (entity.name,))
        
        # Step 3: Delete the entity itself
        cur.execute("DELETE FROM entities WHERE name = %s", (entity.name,))
        
        # Check if anything was deleted
        rows_deleted = cur.rowcount
        
        conn.commit()
        
        return rows_deleted > 0
        
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        db_api.close_db(conn, cur)

# the function below is tested : refresh_entity(Entity(name="bill_gates", sources= [Source(identifier="williamhgates" , type="linkedin")]))
def refresh_entity(entity: Entity) -> bool:
    """
    Delete entity and all related data, then re-insert and scrape fresh.
    
    Args:
        entity: Entity object with name and sources
    
    Returns:
        True if scraping completed successfully, False otherwise
    """
    conn, cur = db_api.open_db()
    
    try:
        # Step 1: Delete documents first (they reference sources)
        cur.execute("""
            DELETE FROM documents 
            WHERE source_id IN (
                SELECT id FROM sources 
                WHERE id IN (SELECT unnest(source_ids) FROM entities WHERE name = %s)
            )
        """, (entity.name,))

        # Step 2: Delete sources (they reference entities via source_ids)
        cur.execute("""
            DELETE FROM sources 
            WHERE id IN (
                SELECT unnest(source_ids) FROM entities WHERE name = %s
            )
        """, (entity.name,))

        # Step 3: Delete entity
        cur.execute("DELETE FROM entities WHERE name = %s", (entity.name,))
        
        # Next Step: Insert entity back
        cur.execute(
            "INSERT INTO entities (name, source_ids) VALUES (%s, %s::int[]) RETURNING id",
            (entity.name, [])  # Start with empty source_ids, we'll update later
        )
        entity_id = cur.fetchone()[0]

        
        if os.path.exists(f"load_cache/data/{entity.name}"):
            shutil.rmtree(f"load_cache/data/{entity.name}")
        
        # Step 3: Insert all sources and collect their IDs
        source_ids = []
        for source in entity.sources:
            cur.execute(
                """
                INSERT INTO sources (type, profile_name) 
                VALUES (%s, %s) 
                ON CONFLICT (type, profile_name) DO UPDATE 
                SET type = EXCLUDED.type 
                RETURNING id
                """,
                (source.type, source.identifier)
            )
            source_id = cur.fetchone()[0]
            source_ids.append(source_id)
        
        # Step 4: Update entity with source_ids
        cur.execute(
            "UPDATE entities SET source_ids = %s::int[] WHERE id = %s",
            (source_ids, entity_id)
        )
        
        conn.commit()
        
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        db_api.close_db(conn, cur)
    
    # Step 5: Group sources by type
    source_groups = {}
    for source in entity.sources:
        if source.type not in source_groups:
            source_groups[source.type] = []
        source_groups[source.type].append(source.identifier)
    
    # Step 6: Send scrape tasks for each group
    all_successful = True
    for source_type, targets in source_groups.items():
        print(f"[REFRESH] Sending scrape task for {source_type}: {targets}")
        result = send_scrape_task_and_wait(source=source_type, targets=targets)
        
        # Check if scraping completed successfully
        if result and result.get('status') == 'done':
            print(f"[REFRESH] ✓ {source_type} scraping completed")
        else:
            print(f"[REFRESH] ✗ {source_type} scraping failed")
            all_successful = False
    
    return all_successful





    