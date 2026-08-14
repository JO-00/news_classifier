import dotenv
dotenv.load_dotenv()
import os, psycopg2 as psycopg



def open_db():
    conn = psycopg.connect(
        os.getenv("DATABASE_URL"),
        connect_timeout=10  # Prevent hanging
    )
    cur = conn.cursor()
    return conn, cur

def close_db(conn, cur):
    if cur is not None:
        cur.close()
    if conn is not None:
        conn.close()

def get_existing_hashes(cur):
    """Get all article hashes already in the database"""
    cur.execute("SELECT article_hash FROM ARTICLES")
    return {row[0] for row in cur.fetchall()} 


def get_next_article_id(cur):
    """Get the next available article_id"""
    cur.execute("SELECT MAX(article_id) FROM ARTICLES")
    result = cur.fetchone()[0]
    return (result + 1) if result is not None else 1




def save_to_db(cur, con, filename, article_hash, article_id):
    try:
        cur.execute(
            "INSERT INTO ARTICLES (article_id, article_name, article_hash) VALUES (%s, %s, %s) ON CONFLICT (article_hash) DO NOTHING",
            (article_id, filename, article_hash)
        )
        con.commit()
        if cur.rowcount > 0:
            print(f"Added {filename} - new article")
        else:
            print(f"{filename} - already exists, skipped")
    except psycopg.Error as e:
        con.rollback()
        print(f"Error saving {filename}: {e}")
        raise
