from sentence_transformers import SentenceTransformer
from tools import get_config
import dotenv,os,asyncio
dotenv.load_dotenv()
# Load model once globally
embedding_model = None
def get_embedding_model():
    """Load or return the embedding model (singleton pattern)"""
    global embedding_model

    if embedding_model is None:
        embedding_model_name = get_config()["embedding_model_name"]
        embedding_model = SentenceTransformer(embedding_model_name) 
    return embedding_model




async def embed_text(text: str) -> list[float]:
    if not text or not text.strip():
        return []
    await asyncio.sleep(0)
    get_embedding_model()
    await asyncio.sleep(0)
    embedding = embedding_model.encode(text, convert_to_numpy=True)
    return [round(x, 4) for x in embedding.tolist()]






async def embed_batch(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    
    texts = [t for t in texts if t and t.strip()]
    if not texts:
        return []
    await asyncio.sleep(0)
    model = get_embedding_model()
    embeddings = embedding_model.encode(texts, convert_to_numpy=True)
    return [[round(x, 4) for x in emb.tolist()] for emb in embeddings]
