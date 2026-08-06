import React, { useState, useEffect } from 'react';

export default function EntityManagement({ entities, onEntityUpdate }) {
  const [selectedEntity, setSelectedEntity] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    sources: [{ type: 'linkedin', identifier: '' }]
  });
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);

  const sourceTypes = ['linkedin', 'facebook'];

  // URL examples for each source type
  const urlExamples = {
    linkedin: 'https://www.linkedin.com/in/williamhgates/recent-activity/all/',
    facebook: 'https://www.facebook.com/zuck'
  };

  useEffect(() => {
    if (selectedEntity) {
      setFormData({
        name: selectedEntity.name,
        sources: selectedEntity.sources.length > 0 
          ? selectedEntity.sources 
          : [{ type: 'linkedin', identifier: '' }]
      });
      setIsEditing(true);
    } else {
      setFormData({
        name: '',
        sources: [{ type: 'linkedin', identifier: '' }]
      });
      setIsEditing(false);
    }
  }, [selectedEntity]);

  const handleAddSource = () => {
    setFormData(prev => ({
      ...prev,
      sources: [...prev.sources, { type: 'linkedin', identifier: '' }]
    }));
  };

  const handleRemoveSource = (index) => {
    setFormData(prev => ({
      ...prev,
      sources: prev.sources.filter((_, i) => i !== index)
    }));
  };

  const handleSourceChange = (index, field, value) => {
    setFormData(prev => ({
      ...prev,
      sources: prev.sources.map((source, i) => 
        i === index ? { ...source, [field]: value } : source
      )
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    // Validate
    if (!formData.name.trim()) {
      setMessage({ type: 'error', text: 'Entity name is required' });
      setLoading(false);
      return;
    }

    const validSources = formData.sources.filter(s => s.identifier.trim());
    if (validSources.length === 0) {
      setMessage({ type: 'error', text: 'At least one source with identifier is required' });
      setLoading(false);
      return;
    }

    const payload = {
      name: formData.name.trim(),
      sources: validSources.map(s => ({
        type: s.type,
        identifier: s.identifier.trim()
      }))
    };

    try {
      const endpoint = isEditing 
        ? 'http://localhost:8000/api/v1/control/modify_entity'
        : 'http://localhost:8000/api/v1/control/add_entity';
      
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();
      
      if (response.ok) {
        setMessage({ 
          type: 'success', 
          text: isEditing ? 'Entity updated successfully!' : 'Entity added successfully!' 
        });
        setSelectedEntity(null);
        setFormData({ name: '', sources: [{ type: 'linkedin', identifier: '' }] });
        setIsEditing(false);
        if (onEntityUpdate) onEntityUpdate();
      } else {
        setMessage({ type: 'error', text: data.message || 'Operation failed' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Network error: ' + err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (entity) => {
    if (!confirm(`Delete entity "${entity.name}"? This cannot be undone.`)) return;
    
    setLoading(true);
    setMessage(null);

    try {
      const response = await fetch(
        `http://localhost:8000/api/v1/control/delete_entity?entity=${entity.name}`,
        { method: 'DELETE' }
      );

      const data = await response.json();
      
      if (response.ok) {
        setMessage({ type: 'success', text: `Entity "${entity.name}" deleted successfully!` });
        setSelectedEntity(null);
        if (onEntityUpdate) onEntityUpdate();
      } else {
        setMessage({ type: 'error', text: data.message || 'Delete failed' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Network error: ' + err.message });
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async (entity) => {
    setLoading(true);
    setMessage(null);

    try {
      const response = await fetch(
        `http://localhost:8000/api/v1/control/refresh_entity?entity=${entity.name}`,
        { method: 'POST' }
      );

      const data = await response.json();
      
      if (response.ok) {
        setMessage({ type: 'success', text: `Entity "${entity.name}" refreshed successfully!` });
        if (onEntityUpdate) onEntityUpdate();
      } else {
        setMessage({ type: 'error', text: data.message || 'Refresh failed' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Network error: ' + err.message });
    } finally {
      setLoading(false);
    }
  };

  // 🔍 NEW: Probe entity - scrape posts for this entity
  const handleProbe = async (entity) => {
    if (!entity || entity.sources.length === 0) {
      setMessage({ type: 'error', text: 'Entity has no sources to probe.' });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      // Get the first source's type (linkedin or facebook)
      const sourceType = entity.sources[0].type;
      
      const response = await fetch(
        `http://localhost:8000/api/v1/control/scrape/${sourceType}`,
        { method: 'POST' }
      );

      const data = await response.json();
      
      if (response.ok) {
        setMessage({ 
          type: 'success', 
          text: `🔍 Probe complete! Found ${data.articles_found || 0} new posts from ${data.profiles_scraped?.length || 0} profiles.` 
        });
        if (onEntityUpdate) onEntityUpdate();
      } else {
        setMessage({ type: 'error', text: data.message || 'Probe failed' });
      }
    } catch (err) {
      console.error('Probe error:', err);
      setMessage({ type: 'error', text: 'Network error: ' + err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-y-auto">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-full">
        {/* LEFT: Entity List */}
        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 flex flex-col h-full min-h-0">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3 flex-shrink-0">
            Entities ({entities?.length || 0})
          </h3>
          
          <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
            {entities?.length === 0 ? (
              <div className="text-center py-8 text-slate-400 text-sm">
                No entities found. Add one using the form.
              </div>
            ) : (
              entities.map((entity) => (
                <div
                  key={entity.name}
                  onClick={() => setSelectedEntity(entity)}
                  className={`p-3 rounded-xl border cursor-pointer transition-all duration-150 ${
                    selectedEntity?.name === entity.name 
                      ? 'bg-indigo-950/50 border-indigo-500' 
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="font-bold text-white text-sm">{entity.name}</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {entity.sources?.length || 0} sources
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {/* 🔍 PROBE BUTTON */}
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleProbe(entity);
                        }}
                        className="text-[10px] text-emerald-400 hover:text-emerald-300 bg-slate-900 px-2 py-1 rounded border border-slate-800 flex items-center gap-1"
                        title="Probe entity for new posts"
                      >
                        🔍 Probe
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRefresh(entity);
                        }}
                        className="text-[10px] text-cyan-400 hover:text-cyan-300 bg-slate-900 px-2 py-1 rounded border border-slate-800"
                      >
                        🔄
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(entity);
                        }}
                        className="text-[10px] text-red-400 hover:text-red-300 bg-slate-900 px-2 py-1 rounded border border-slate-800"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  {entity.sources?.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {entity.sources.map((source, idx) => (
                        <span key={idx} className="text-[8px] font-mono text-slate-500 bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800">
                          {source.type}:{source.identifier}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* RIGHT: Add/Edit Form */}
        <div className="bg-slate-950/40 border border-slate-800/80 rounded-xl p-4 flex flex-col h-full min-h-0">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-3 flex-shrink-0">
            {isEditing ? '✏️ Edit Entity' : '➕ Add Entity'}
          </h3>

          {message && (
            <div className={`p-3 rounded-lg text-sm mb-4 flex-shrink-0 ${
              message.type === 'success' 
                ? 'bg-green-950/50 border border-green-800 text-green-400' 
                : 'bg-red-950/50 border border-red-800 text-red-400'
            }`}>
              {message.text}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
            {/* Entity Name */}
            <div className="flex-shrink-0 mb-4">
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                Entity Name
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="e.g., bill_gates, elon_musk"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                required
              />
            </div>

            {/* Sources */}
            <div className="flex-1 min-h-0 overflow-y-auto mb-4">
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                Data Sources
              </label>
              <div className="space-y-2">
                {formData.sources.map((source, index) => (
                  <div key={index} className="flex gap-2 items-center">
                    <select
                      value={source.type}
                      onChange={(e) => {
                        handleSourceChange(index, 'type', e.target.value);
                        // Clear identifier when type changes to show new example
                        handleSourceChange(index, 'identifier', '');
                      }}
                      className="bg-slate-950 border border-slate-800 rounded-lg px-2 py-2 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
                    >
                      {sourceTypes.map(type => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={source.identifier}
                      onChange={(e) => handleSourceChange(index, 'identifier', e.target.value)}
                      placeholder={`e.g., ${urlExamples[source.type] || 'enter source URL'}`}
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                    {formData.sources.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSource(index)}
                        className="text-red-400 hover:text-red-300 text-sm px-2"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={handleAddSource}
                className="mt-2 text-xs text-indigo-400 hover:text-indigo-300 transition-colors"
              >
                + Add Source
              </button>
            </div>

            {/* Actions */}
            <div className="flex gap-3 flex-shrink-0 pt-3 border-t border-slate-800">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2 px-4 bg-indigo-500 hover:bg-indigo-400 disabled:bg-slate-700 disabled:text-slate-500 text-slate-950 font-bold rounded-lg transition-colors"
              >
                {loading ? 'Saving...' : (isEditing ? 'Update Entity' : 'Add Entity')}
              </button>
              {isEditing && (
                <button
                  type="button"
                  onClick={() => setSelectedEntity(null)}
                  className="py-2 px-4 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}