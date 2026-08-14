#!/usr/bin/env python
"""
Cron job script to periodically recluster all existing chunks with waiting queue items.
Call with: python scripts/recluster_cron.py
"""

import sys
import os
import pickle
from pathlib import Path
from load_cache.cache_helpers import trigger_global_reclustering
from load_cache.saving import save_clusters

# Add project root to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from load_cache.queue_service import get_queue, clear_waiting_queue
# Cache file paths
HDBSCAN_CACHE_FILE = "load_cache/HDBSCAN_clusters.pkl"
BOW_CACHE_FILE = "load_cache/BOW_clusters.pkl"
AGG_CACHE_FILE = "load_cache/AGG_clusters.pkl"

def run_reclustering(entity):
    """Load existing clusters and waiting queue, then recluster all chunks."""
    print("="*60)
    print("🔄 CRON JOB: Starting periodic reclustering...")
    print("="*60)
    
    try:
        # 1. Load existing clusters from pickle files
        print("📂 Loading existing clusters from cache...")
        
        if (
            os.path.exists(HDBSCAN_CACHE_FILE) 
            and os.path.exists(BOW_CACHE_FILE) 
            and os.path.exists(AGG_CACHE_FILE)
        ):    
            print("PATHS ALREADY EXIST")
            
            with open(HDBSCAN_CACHE_FILE, "rb") as f:
                hdbscan_clusters = pickle.load(f)

            with open(BOW_CACHE_FILE, "rb") as f:
                bow_clusters = pickle.load(f)

            with open(AGG_CACHE_FILE, "rb") as f:
                agg_clusters = pickle.load(f)
        else:
            print("❌ Cache files not found. Cannot proceed.")
            return
        
        if max(len(hdbscan_clusters) , len(bow_clusters) , len(agg_clusters)) == 0:
            print("⚠️ No clusters found. Nothing to recluster.")
            return
        
        print(f"Loaded: HDBSCAN({len(hdbscan_clusters)}), BOW({len(bow_clusters)}), AGG({len(agg_clusters)})")
        
        # 2. Get waiting chunks from queue
        print("📋 Checking waiting queue...")
        waiting_queue = get_queue()
        waiting_chunks = [item["chunk"] for item in waiting_queue]
        print(f"Waiting chunks: {len(waiting_chunks)}")
        
        if len(waiting_chunks) == 0:
            print("ℹ️ Queue is empty")
        
        # 3. Run global reclustering with waiting chunks
        print("🔄 Running global reclustering...")
        all_cluster_groups = [hdbscan_clusters, bow_clusters, agg_clusters]
        
        new_hdbscan, new_bow, new_agg = trigger_global_reclustering(
            new_chunks=[],
            waiting_chunks=waiting_chunks,
            all_cluster_groups=all_cluster_groups,
            entity = entity
        )
        
        # 4. Save updated clusters
        print("💾 Saving reclustered clusters...")
        
        save_clusters(hdbscan_clusters , bow_clusters , agg_clusters)
        
        # 5. Clear the waiting queue
        print("🧹 Clearing waiting queue...")
        clear_waiting_queue()
        
        print("="*60)
        print("✅ CRON JOB: Reclustering complete!")
        print(f"New clusters: HDBSCAN({len(new_hdbscan)}), BOW({len(new_bow)}), AGG({len(new_agg)})")
        print(f"Processed {len(waiting_chunks)} waiting chunks")
        print("="*60)
        
    except Exception as e:
        print(f"❌ CRON JOB FAILED: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    run_reclustering()