import os
import pickle
from typing import List, Dict
from data_structures import Entity


# Default structure if file doesn't exist
DEFAULT_STABILITY = {
    "bm25": [],
    "hdbscan": [],
    "aggregate": []
}

def load_stability_curve(entity : Entity = None) -> Dict[str, List[float]]:
    """
    Load stability curve data from pickle file.
    Returns empty structure if file doesn't exist.
    """
    if entity is not None:
        STABILITY_FILE = f"load_cache/data/{entity.name}/stability_metrics_store.pkl"
    else:
        STABILITY_FILE = "load_cache/stability_metrics_store.pkl"
    if os.path.exists(STABILITY_FILE):
        try:
            with open(STABILITY_FILE, "rb") as f:
                data = pickle.load(f)
                # Ensure all keys exist
                for key in DEFAULT_STABILITY.keys():
                    if key not in data:
                        data[key] = []
                return data
        except (pickle.PickleError, EOFError, FileNotFoundError):
            # If file is corrupted, return default
            return DEFAULT_STABILITY.copy()
    else:
        return DEFAULT_STABILITY.copy()

def save_stability_curve(data: Dict[str, List[float]], entity : Entity) -> None:
    """
    Save stability curve data to pickle file.
    """
    if entity is not None:
        STABILITY_FILE = f"load_cache/data/{entity.name}/stability_metrics_store.pkl"
    else:
        STABILITY_FILE = "load_cache/stability_metrics_store.pkl"
    # Create directory if it doesn't exist
    os.makedirs(os.path.dirname(STABILITY_FILE), exist_ok=True)
    
    with open(STABILITY_FILE, "wb") as f:
        pickle.dump(data, f)
    print(f"Stability curve saved to {STABILITY_FILE}")

def update_stability_curve(
    bm25_score: float,
    hdbscan_score: float,
    agg_score: float,
    entity : Entity
) -> None:
    """
    Update stability curve with new scores and save to file.
    
    Args:
        bm25_score: Stability score for BM25/BOW algorithm
        hdbscan_score: Stability score for HDBSCAN algorithm
        agg_score: Stability score for Aggregate algorithm
    """
    # Load current data
    data = load_stability_curve(entity)
    
    # Append new scores
    data["bm25"].append(bm25_score)
    data["hdbscan"].append(hdbscan_score)
    data["aggregate"].append(agg_score)
    
    # Save back to file
    save_stability_curve(data, entity)
    
    print(f"Stability updated - Points: {len(data['bm25'])}")

def get_stability_curve(entity : Entity) -> Dict[str, List[float]]:
    """
    Get the current stability curve data.
    Returns the data structure directly for API endpoints.
    """
    return load_stability_curve(entity)

def reset_stability_curve(entity : Entity) -> None:
    """
    Reset stability curve to empty state.
    Useful for testing or starting fresh.
    """
    save_stability_curve(DEFAULT_STABILITY.copy(),entity)
    print("Stability curve reset to empty")