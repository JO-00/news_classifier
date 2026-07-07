import sqlite3



def open_db(database_path):
    """Open database connection and create table if it doesn't exist"""
    con = sqlite3.connect(database_path)
    cur = con.cursor()
    cur.execute("""
        CREATE TABLE IF NOT EXISTS ARTICLES (
            article_id INT AUTO_INCREMENT PRIMARY KEY,
            article_name varchar(100),
            article_hash varchar(32) UNIQUE
        );
    """)
    con.commit()
    return con, cur



def get_existing_hashes(cur):
    """Get all article hashes already in the database"""
    cur.execute("SELECT article_hash FROM ARTICLES")
    return {row[0] for row in cur.fetchall()} 


def get_next_article_id(cur):
    """Get the next available article_id"""
    cur.execute("SELECT MAX(article_id) FROM ARTICLES")
    result = cur.fetchone()[0]
    return (result + 1) if result is not None else 1




def save_to_db(cur,con,filename,article_hash,article_id):
    
    cur.execute(
                "INSERT INTO ARTICLES (article_id, article_name, article_hash) VALUES (?, ?, ?)",
                (article_id,filename, article_hash)
            )
    con.commit()
    print(f"Added {filename} - new article")