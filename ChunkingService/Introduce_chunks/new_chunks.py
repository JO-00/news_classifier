from ChunkingService.Introduce_chunks import metrics
from load_cache import cache_helpers
from data_structures import *
from ChunkingService.Synthesize.extract_clusters import build_entity_profile
from ChunkingService.Synthesize.topic_labeling import label_clusters
from load_cache import queue_service
from ChunkingService.semantic.chunks import embedding_model

import numpy as np,asyncio



def assign_chunk_to_cluster(
    chunk: Chunk |Post ,
    clusters: list[Cluster]
) -> Cluster: #returns either Cluster or None to say where a chunk should lay

    distances = metrics.calculate_closeness(chunk, clusters)

    # distances is probably {cluster_id: similarity}
    ranked = sorted(
        distances.items(),
        key=lambda x: x[1],
        reverse=True
    )

    if len(ranked) < 2:
        return None

    print("\nSimilarity ranking:")
    for cluster_id, score in ranked:
        print(f"Cluster {cluster_id}: {score:.4f}")


    similarities = [score for _, score in ranked]

    area = sum(similarities) / len(similarities)
    relative_margin = (similarities[0] - similarities[1]) / similarities[0]
    

    print(f"\narea(mean similarity) = {area}")
    print(f"relative_margin = {relative_margin}")


    # winner
    best_cluster_id = ranked[0][0]

    best_cluster = clusters[best_cluster_id]

    print("\n\n======== BEST CLUSTER ========")
    print(f"Cluster ID: {best_cluster.id}")
    print(f"Label: {best_cluster.label}")
    print(f"Chunks: {len(best_cluster.chunks)}")


    if relative_margin >= 0.7:
        return clusters[best_cluster_id]
    if relative_margin <=0.3:
        return None
    return best_cluster if area < 0.3 else None




async def append_chunk_to_cluster(
        chunk : Chunk |Post , cluster : Cluster
):
    cluster.centroid_embedding = np.mean([chunk.chunk_embedding if isinstance(chunk,Chunk) else chunk.post_embedding] + 
            [C.chunk_embedding for C in cluster.chunks],
            axis=0
        ).tolist()
    cluster.chunks.append(chunk)
    cluster.change_ratio = (cluster.change_ratio * len(cluster.chunks) + 1 ) / len(cluster.chunks)
    cluster.entity_profile = build_entity_profile(cluster.chunks)
    if cluster.change_ratio > 0.25 :
        asyncio.create_task(label_clusters([cluster]))
        cluster.change_ratio = 0



def calculate_threshold(cluster_groups: list[list[Cluster]]) -> float:
    """
    Calculate queue threshold based on the smallest algorithm.
    
    Args:
        cluster_groups: List of cluster groups from all algorithms
    
    Returns:
        Threshold value (0.25 * total chunks in smallest algorithm)
    """
    # Find the algorithm with the fewest total chunks across all its clusters
    smallest_group = min(
        cluster_groups,
        key=lambda clusters: sum(len(cluster.chunks) for cluster in clusters)
    )
    
    # Calculate total chunks in the smallest algorithm
    total_chunks = sum(len(cluster.chunks) for cluster in smallest_group)
    
    # Threshold is 25% of that total
    threshold = 0.25 * total_chunks
    
    print(f"Smallest algorithm has {total_chunks} total chunks")
    print(f"Queue threshold = {threshold}")
    
    return threshold


async def guide_new_chunks(
    chunks: list[Chunk] | list[Post],
    entity : Entity,
    **kwargs: list[Cluster], # HDBSCAN, BOW, AGG
    
) -> dict[str, list[Cluster]]:  # Return updated clusters
    """
    Guides new chunks to appropriate clusters for EACH algorithm independently.
    Each algorithm has its own perspective and clusters.
    Returns updated cluster groups.
    """
    # Calculate threshold once at the start
    all_cluster_groups = list(kwargs.values())
    threshold = calculate_threshold(all_cluster_groups)
    
    for chunk in chunks:
        chunk_added_to_queue = False
        
        for algorithm_name, cluster_group in kwargs.items():
            target_cluster = assign_chunk_to_cluster(chunk, cluster_group)
            await asyncio.sleep(0)
            if target_cluster is not None:
                append_chunk_to_cluster(chunk, target_cluster)
                queue_service.update_cache(algorithm_name, cluster_group, entity)
            else:
                if not chunk_added_to_queue:
                    threshold_reached = queue_service.add_to_waiting_queue(chunk, threshold,entity)
                    chunk_added_to_queue = True
                    
                    if threshold_reached:
                        print(f"Queue threshold reached. Triggering global reclustering...")
                        
                        waiting_chunks = [item["chunk"] for item in queue_service.get_waiting_chunks(entity)]
                        
                        new_cluster_groups = await cache_helpers.trigger_global_reclustering(
                            chunks,
                            waiting_chunks,
                            all_cluster_groups,
                            entity
                        )
                        
                        algorithm_names = list(kwargs.keys())
                        for idx, algo_name in enumerate(algorithm_names):
                            kwargs[algo_name] = new_cluster_groups[idx]
                        
                        queue_service.clear_waiting_queue(entity)
                        print("Global reclustering complete. Queue is now empty.")
                        
                        # Return updated clusters
                        return kwargs
    
    # Return updated clusters (even if no reclustering happened)
    return kwargs



# this is purely for testing
if __name__ == "__main__":
    import numpy as np

    def make_post(
        key,
        title,
        author,
        content,
    ):
        text = f"{title} {content}"

        return Post(
            document_key=str(key),
            title=title,
            author=author,
            content=content,
            published_at="2026-07-31",
            created_at="2026-07-31",
            updated_at="2026-07-31",
            content_hash=f"hash{key}",
            source="linkedin",
            post_embedding=embedding_model.embed_text(text),
        )


    # ---------------------------------------------------------------
    # Fake company posts
    # ---------------------------------------------------------------

    posts = [

        # ---------------- MICROSOFT AI ----------------

        make_post(
            1,
            "Azure AI Agents launch",
            "Microsoft",
            "Microsoft announces new Azure AI agents for enterprise automation and intelligent workflows."
        ),

        make_post(
            2,
            "Microsoft expands Azure AI platform",
            "Microsoft",
            "Azure AI infrastructure receives new GPU capabilities for large language model training."
        ),

        make_post(
            3,
            "Copilot gets new enterprise features",
            "Microsoft",
            "Microsoft improves Copilot with advanced reasoning models and AI assistant capabilities."
        ),


        # ---------------- MICROSOFT SECURITY ----------------

        make_post(
            4,
            "Microsoft Security Copilot update",
            "Microsoft",
            "Microsoft introduces new cybersecurity AI tools to detect threats faster."
        ),

        make_post(
            5,
            "Defending organizations with AI",
            "Microsoft",
            "New Microsoft security systems use artificial intelligence to analyze cyber attacks."
        ),


        # ---------------- MICROSOFT GAMING ----------------

        make_post(
            6,
            "Xbox cloud gaming expansion",
            "Microsoft",
            "Microsoft expands Xbox cloud gaming services with better streaming performance."
        ),

        make_post(
            7,
            "New Xbox gaming ecosystem",
            "Microsoft",
            "Microsoft announces improvements to gaming platforms and player experiences."
        ),


        # ---------------- OPENAI ----------------

        make_post(
            8,
            "OpenAI releases new reasoning model",
            "OpenAI",
            "OpenAI introduces a new AI model focused on advanced reasoning and problem solving."
        ),

        make_post(
            9,
            "OpenAI research breakthrough",
            "OpenAI",
            "OpenAI researchers publish new results in artificial intelligence reasoning."
        ),


        # ---------------- QUANTUM ----------------

        make_post(
            10,
            "Microsoft quantum computing roadmap",
            "Microsoft",
            "Microsoft announces progress toward scalable quantum computing technologies."
        ),

        make_post(
            11,
            "Quantum hardware research update",
            "Microsoft",
            "Microsoft continues research into quantum processors and quantum algorithms."
        ),
    ]


    # ---------------------------------------------------------------
    # Initial empty clusters
    # ---------------------------------------------------------------
    # add await for embed_text TODO
    dummy_cluster = Cluster(
        id=0,
        centroid_embedding=embedding_model.embed_text(
            "technology artificial intelligence"
        ),
        chunks=[],
        entity_profile={},
        label="Initial",
        change_ratio=0,
    )


    hdbscan_clusters = []
    bow_clusters = []
    agg_clusters = []


    entity = Entity(
        name="Microsoft",
        sources=[]
    )


    # ---------------------------------------------------------------
    # Run
    # ---------------------------------------------------------------

    print("=" * 70)
    print("Testing guide_new_chunks() with realistic dataset")
    print("=" * 70)

    # here its supposed to be await, TODO!
    updated = guide_new_chunks(
        posts,
        entity,
        HDBSCAN=hdbscan_clusters,
        BOW=bow_clusters,
        AGG=agg_clusters,
    )


    print("\nReturned algorithms:", list(updated.keys()))


    for algo_name, clusters in updated.items():

        print("\n" + "-" * 60)
        print(algo_name)
        print("-" * 60)

        print("Number of clusters:", len(clusters))


        for cluster in clusters:

            print(
                f"\nCluster {cluster.id} | "
                f"Label={cluster.label} | "
                f"Posts={len(cluster.chunks)}"
            )

            for post in cluster.chunks:
                print(
                    f"   - [{post.author}] {post.title}"
                )
