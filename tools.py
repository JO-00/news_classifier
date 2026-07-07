import json

def load_config():
    with open('config.json', 'r') as f:
        return json.load(f)

def get_config():
    config = load_config()
    db_path = config.get('database_path', 'articles.db')
    min_word_count_per_chunk = config.get('min_word_count_per_chunk', 100)
    max_word_count_per_chunk = config.get('max_word_count_per_chunk',500)
    articles_dir = config.get('articles_directory', "articles")
    embedding_model_name = config.get("embedding_model_name","sentence-transformers/all-MiniLM-L6-v2")
    return {
        "db_path" : db_path,
        "min_word_count_per_chunk" : min_word_count_per_chunk,
        "max_word_count_per_chunk" : max_word_count_per_chunk,
        "articles_dir" : articles_dir,
        "embedding_model_name" : embedding_model_name
    }