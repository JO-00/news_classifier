import React, { useState } from 'react';

export default function EntitySearch({ entity }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim() || !entity) {
      console.log('No query or entity');
      return;
    }

    console.log('Searching for:', query, 'in entity:', entity.name);
    setLoading(true);
    setHasSearched(true);
    try {
      const response = await fetch('http://localhost:8000/api/v1/visualization/search_posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: entity.name,
          search_item: query.trim()
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Search API Error:', errorText);
        throw new Error('Search failed');
      }
      
      const data = await response.json();
      console.log('Search results:', data);
      
      // Handle both direct array and { value: [...] } format
      const resultsArray = Array.isArray(data) ? data : (data.value || []);
      setResults(resultsArray);
    } catch (err) {
      console.error('Search failed:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 h-full">
      {/* Search Form - fixed at top */}
      <form onSubmit={handleSearch} className="flex-shrink-0 mb-4">
        <div className="flex gap-3">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search posts for ${entity?.name || 'entity'}...`}
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={!query.trim() || loading}
            className="px-6 py-3 bg-indigo-500 hover:bg-indigo-400 disabled:bg-slate-700 disabled:text-slate-500 text-slate-950 font-bold rounded-xl transition-colors"
          >
            {loading ? 'Searching...' : '🔍 Search'}
          </button>
        </div>
      </form>

      {/* Results Container - scrollable */}
      <div className="flex-1 overflow-y-auto space-y-3 pr-2 custom-scrollbar min-h-0">
        {!hasSearched ? (
          <div className="text-center py-12">
            <div className="w-12 h-12 rounded-full border border-dashed border-slate-800 flex items-center justify-center mx-auto mb-3">
              <span className="text-slate-500 text-xl">🔍</span>
            </div>
            <p className="text-slate-400">Enter a search term to find posts</p>
            <p className="text-sm text-slate-500 mt-2">Search by content, author, or title</p>
          </div>
        ) : loading ? (
          <div className="text-center py-12">
            <p className="text-slate-400 animate-pulse">Searching...</p>
          </div>
        ) : results.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-slate-400">No results found for "{query}"</p>
            <p className="text-sm text-slate-500 mt-2">Try a different search term</p>
          </div>
        ) : (
          <>
            <div className="text-xs text-slate-500 mb-2">
              Found {results.length} result{results.length > 1 ? 's' : ''}
            </div>
            {results.map((post, index) => (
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
                  </div>
                )}
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}