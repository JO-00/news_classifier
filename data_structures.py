from pydantic import BaseModel, field_validator
from typing import Tuple, Optional
import re
from typing import Literal
from hashlib import sha256
from random import randint




class Source(BaseModel):
    type: Literal["linkedin", "facebook", "rss", "web_search"]
    identifier: str
    def __hash__(self):
        return hash((self.type, self.identifier))

    @field_validator('identifier')
    @classmethod
    def prevent_empty_identifier(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("identifier cannot be empty or blank")
        return cleaned

    def __hash__(self):
        return hash((self.type, self.identifier))

class Entity(BaseModel):
    name: str
    sources: list[Source]
    def __hash__(self):
        return hash((self.name, tuple(self.sources)))









class Article(BaseModel):
    article_id: int
    article_hash: str
    article_text: str
    article_embedding: list[float]
    
    @field_validator('article_hash')
    def validate_hash(cls, v):
        """Validate SHA-256 hash format (64 hex characters)"""
        if not re.match(r'^[a-fA-F0-9]{64}$', v):
            raise ValueError(f'Invalid hash format: {v}')
        return v.lower()
    
    @field_validator('article_text')
    def validate_text(cls, v):
        """Ensure text is not empty"""
        if not v or not v.strip():
            raise ValueError('Article text cannot be empty')
        return v.strip()
    '''
    @field_validator('article_embedding')
    def validate_embedding(cls, v):
        """Validate embedding is not empty"""
        if not v:
            raise ValueError('Embedding cannot be empty')
        return v
    '''


class Chunk(BaseModel):
    chunk_id: int
    chunk_text: str
    chunk_embedding: list[float] = []
    article_id: int = -1
    position: Tuple[int, int] =(1,2)
    
    @field_validator('chunk_text')
    def validate_chunk_text(cls, v):
        """Ensure chunk text is not empty"""
        if not v or not v.strip():
            raise ValueError('Chunk text cannot be empty')
        return v.strip()
    '''
    @field_validator('chunk_embedding')
    def validate_chunk_embedding(cls, v):
        """Validate embedding is not empty"""
        if not v:
            raise ValueError('Chunk embedding cannot be empty')
        return v
    '''
    @field_validator('position')
    def validate_position(cls, v):
        """Validate position tuple"""
        if not isinstance(v, tuple) or len(v) != 2:
            raise ValueError('Position must be a tuple of (start, end)')
        if v[0] >= v[1]:
            raise ValueError('Start position must be less than end position')
        return v
    
    def __hash__(self):
        return hash(tuple(self.chunk_embedding))


class Post(BaseModel):
    document_key : str
    title : str
    author : str
    content : str
    published_at : str
    created_at : str
    updated_at : str
    content_hash : str
    source : str
    post_embedding : list[float] = []

    def __hash__(self):
        return hash(tuple(self.post_embedding))
    def __repr__(self):
        return f"Post(document_key='{self.document_key}', title='{self.title[:50]}...', author='{self.author}', published_at='{self.published_at}')"

class Cluster(BaseModel):
    id : int
    centroid_embedding : list[float]
    chunks : list[Chunk] | list[Post]
    entity_profile : dict[str , dict [str , float]] #example {"ORG" : {"openAI" : 0.35 , "Microsoft" : 0.1} , "..." : {...}}
    label : Optional[str]
    change_ratio : Optional[float] = 0

    def __hash__(self):
        return hash(tuple(self.centroid_embedding))









def post_to_chunk(post : Post) -> Chunk:
    return Chunk(
        chunk_id = randint(0,32768),
        chunk_text = post.title + "\n" + post.content,
        chunk_embedding=post.post_embedding
    )





