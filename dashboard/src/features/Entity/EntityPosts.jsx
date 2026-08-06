import React, { useState, useEffect, useCallback } from 'react';

export default function EntityPosts({ entity, source }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);

  const loadPosts = useCallback(async (startOffset = 0) => {
    if (!source) {
      console.log('No source available for posts');
      return;
    }
    
    console.log('Loading posts for source:', source);
    setLoading(true);
    try {
      const response = await fetch('http://localhost:8000/api/v1/visualization/scroll_posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: {
            type: source.type,
            identifier: source.identifier
          },
          start_offset: startOffset
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error:', errorText);
        throw new Error('Failed to fetch posts');
      }
      
      const data = await response.json();
      console.log('Posts received:', data);
      
      if (startOffset === 0) {
        setPosts(data.posts || []);
      } else {
        setPosts(prev => [...prev, ...(data.posts || [])]);
      }
      
      setTotal(data.total || 0);
      setHasMore(data.has_more || false);
      setOffset(startOffset + (data.posts?.length || 0));
    } catch (err) {
      console.error('Failed to load posts:', err);
    } finally {
      setLoading(false);
    }
  }, [source]);

  const loadMore = () => {
    if (!loading && hasMore) {
      loadPosts(offset);
    }
  };

  // Fetch posts when source changes
  useEffect(() => {
    if (source) {
      console.log('Source changed, loading posts...');
      loadPosts(0);
    } else {
      console.log('No source available');
    }
  }, [source, loadPosts]);

  if (!source) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-center">
          <p className="text-slate-400">No source configured for this entity</p>
          <p className="text-sm text-slate-500 mt-2">Add a source to view posts</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full">
      {/* Header - fixed at top */}
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div>
          <h3 className="text-sm font-semibold text-slate-300">Recent Posts</h3>
          <p className="text-xs text-slate-500">Total: {total} posts</p>
        </div>
        <button
          onClick={() => loadPosts(0)}
          className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors"
        >
          🔄 Refresh
        </button>
      </div>

      {/* Scrollable posts container - this is the key fix */}
      <div className="flex-1 overflow-y-auto space-y-3 pr-2 custom-scrollbar min-h-0">
        {loading && posts.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-slate-400 animate-pulse">Loading posts...</p>
          </div>
        ) : posts.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-slate-400">No posts found</p>
            <p className="text-sm text-slate-500 mt-2">Posts will appear here once scraped</p>
          </div>
        ) : (
          <>
            {posts.map((post, index) => (
              <div key={post.document_key || index} className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 hover:border-slate-700 transition-colors">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-slate-200 text-sm truncate">
                      {post.title || 'Untitled'}
                    </h4>
                    <p className="text-xs text-slate-400 mt-1">
                      {post.author || 'Unknown author'} • {post.published_at || 'Unknown date'}
                    </p>
                    <p className="text-sm text-slate-300 mt-3 line-clamp-3">
                      {post.content || 'No content available'}
                    </p>
                  </div>
                  <div className="flex-shrink-0">
                    <span className="text-[10px] font-mono text-slate-500 bg-slate-900 px-2 py-1 rounded border border-slate-800">
                      #{index + 1}
                    </span>
                  </div>
                </div>
                {post.source && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-500 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                      {post.source}
                    </span>
                    {post.content_hash && (
                      <span className="text-[10px] font-mono text-slate-600">
                        {post.content_hash.substring(0, 8)}...
                      </span>
                    )}
                  </div>
                )}
              </div>
            ))}
            
            {/* Load more button */}
            {hasMore && !loading && posts.length > 0 && (
              <button
                onClick={loadMore}
                className="w-full py-3 text-sm text-indigo-400 hover:text-indigo-300 transition-colors border border-dashed border-slate-800 rounded-xl hover:border-indigo-800"
              >
                Load More ({total - posts.length} remaining)
              </button>
            )}
            
            {loading && posts.length > 0 && (
              <div className="text-center py-4">
                <span className="text-xs text-slate-500 animate-pulse">Loading more posts...</span>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}