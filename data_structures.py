from pydantic import BaseModel, field_validator
from typing import Tuple, Optional
import re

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
    chunk_embedding: list[float]
    article_id: int
    position: Tuple[int, int] 
    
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




class Cluster(BaseModel):
    id : int
    centroid_embedding : list[float]
    chunks : list[Chunk]
    entity_profile : dict[str , dict [str , float]] #example {"ORG" : {"openAI" : 0.35 , "Microsoft" : 0.1} , "..." : {...}}
    label : Optional[str]
    change_ratio : Optional[float] = 0



