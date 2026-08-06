import os
import hashlib,PyPDF2,docx,tools as tools
from pathlib import Path
from typing import Dict
from ChunkingService.chunk_extractor.fetch_articles.db_api import *
from ChunkingService.chunk_extractor.fetch_articles.db_api import *
from data_structures import Article



#INTERNAL
def get_file_hash(filepath):
    """Calculate hash of the raw file (binary mode)"""
    sha256_hash = hashlib.sha256()
    with open(filepath, "rb") as f:
        for byte_block in iter(lambda: f.read(4096), b""):
            sha256_hash.update(byte_block)
    return sha256_hash.hexdigest()

#INTERNAL
def read_article(filepath):
    """Read content based on file extension"""

    
    extension = Path(filepath).suffix.lower()
    
    if extension == '.pdf':
        with open(filepath, 'rb') as f:
            pdf = PyPDF2.PdfReader(f)
            return "\n".join([page.extract_text() for page in pdf.pages])
    elif extension == '.docx':
        doc = docx.Document(filepath)
        return "\n".join([p.text for p in doc.paragraphs])
    else:  # .txt, .md, etc.
        with open(filepath, 'r', encoding='utf-8') as f:
            return f.read()






#EXPOSED API TO CHUNK_SLICE
def fetch_articles() -> Dict[int, Article]:
    config = tools.get_config()

    con, cur = open_db()
    existing_hashes = get_existing_hashes(cur)

    articles: Dict[int, Article] = {}
    articles_dir = config["articles_dir"]

    if not os.path.exists(articles_dir):
        print(f"Directory '{articles_dir}' not found!")
        con.close()
        return {}

    for filename in os.listdir(articles_dir):
        filepath = os.path.join(articles_dir, filename)

        if not os.path.isfile(filepath):
            continue

        article_hash = get_file_hash(filepath)

        try:
            content = read_article(filepath)

            if article_hash in existing_hashes:
                print(f"Skipping {filename} - already in database")
                continue

            article_id = get_next_article_id(cur)

            article = Article(
                article_id=article_id,
                article_hash=article_hash,
                article_text=content,
                article_embedding=[]
            )

            articles[article_id] = article

            save_to_db(cur, con, filename, article_hash, article_id)

            print(f"Added {filename} - new article (ID: {article_id})")

        except Exception as e:
            print(f"Error processing {filename}: {e}")

    con.close()

    print(f"\nLoaded {len(articles)} new articles")
    return articles






