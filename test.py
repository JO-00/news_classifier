import pickle

for algorithm in ("hdbscan" , "bow" , "agg" , "queue"):
    with open(f"load_cache/data/bill_gates/{algorithm}.pkl","rb") as f:
        clusters = pickle.load(f)
        print(algorithm)
        for cluster in clusters:
            print(f"cluster label = {cluster.label}")