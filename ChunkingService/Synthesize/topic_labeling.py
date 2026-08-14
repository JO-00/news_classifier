from data_structures import Cluster, Chunk, Post
import json
from hashlib import sha256
from ChunkingService.semantic.chunks import chunk_relevance
import math, ollama,requests
from ChunkingService.semantic.chunks import embedding_model
from load_cache.saving import save_clusters
import math,asyncio


MODEL = "qwen2.5:3b"

def warmup_model():
    ollama.generate(
        model="qwen2.5:3b",
        prompt="",
        keep_alive="1h",
        options={
            "num_gpu": 999, 
            "temperature": 0.7, 
            "num_predict": 1, 
            "num_ctx": 2048
        }
    )

async def call_ollama(prompt: str, system_prompt: str = "") -> str:
    response = await asyncio.to_thread(
        ollama.chat,
        model="qwen2.5:3b",
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": prompt}
        ],
        options={
            "num_ctx": 2048,
            "temperature": 0.7,
            "num_gpu": 999
        }
    )

    return response["message"]["content"].strip()

estimate_tokens = lambda text : math.ceil(len(text.split()) * 1.3)


def get_cluster_text(cluster: Cluster, max_tokens_per_cluster: int = 500) -> str:
    """Returns cluster text sorted by similarity, truncated exactly at token limit"""
    def get_data(chunk : Chunk | Post):
        if isinstance(chunk, Chunk):
            return chunk.chunk_embedding , chunk.chunk_text
        return chunk.post_embedding , chunk.title + " " +chunk.content
    
    def similarity(chunk):
        return 1 - chunk_relevance.cosine_distance(
            get_data(chunk)[0],
            cluster.centroid_embedding
        )

    chunks = sorted(
        cluster.chunks,
        key=similarity,
        reverse=True
    )

    max_chars = max_tokens_per_cluster * 4

    text = ""

    for chunk in chunks:
        remaining = max_chars - len(text)

        if remaining <= 0:
            break
        chunk_text = get_data(chunk)[1]
        if len(chunk_text) > remaining:
            text += chunk_text[:remaining]
            break

        text += chunk_text + "\n"

    return text.strip()

with open("./ChunkingService/Synthesize/context.txt", "r", encoding="utf-8") as f:
    system_prompt = f.read()

async def send_batch(sections):
    def extract_list(response: str) -> list[str]:
        start = response.find("[")
        end = response.rfind("]")

        if start == -1 or end == -1 or end < start:
            return []

        candidate = response[start:end + 1]

        try:
            result = json.loads(candidate)

            if isinstance(result, list) and all(isinstance(x, str) for x in result):
                return result

        except json.JSONDecodeError:
            pass

        return []

    prompt = "\n".join(sections)
    print("prompting...")
    response = await call_ollama(system_prompt + prompt)

    return extract_list(response)

async def label_clusters(
    clusters: list[Cluster],
    algorithm : str,
    entity = None,
    max_tokens_per_request: int = 1000,
    max_clusters_per_batch: int = 8
):
    assert algorithm in ("hdbscan" , "bow" , "agg")
    all_labels = []

    current_sections = []
    current_tokens = 0
    current_count = 0

    for cluster in clusters:
        text = get_cluster_text(cluster)

        # Estimate the next section size before committing it
        next_section = f"""
                =======================
                TEXT {current_count + 1}
                =======================
                {text}
                """

        section_tokens = estimate_tokens(next_section)

        # Flush BEFORE adding the next section
        if (
            current_sections and
            (
                current_tokens + section_tokens > max_tokens_per_request
                or len(current_sections) >= max_clusters_per_batch
            )
        ):
            labels = await send_batch(current_sections)
            all_labels.extend(labels)

            current_sections = []
            current_tokens = 0
            current_count = 0

            # Rebuild section after reset
            next_section = f"""
                    =======================
                    TEXT {current_count + 1}
                    =======================
                    {text}
                    """

            section_tokens = estimate_tokens(next_section)

        current_sections.append(next_section)
        current_tokens += section_tokens
        current_count += 1

    # Flush remaining batch
    if current_sections:
        labels = await send_batch(current_sections)
        all_labels.extend(labels)

    # Safety fallback
    if len(all_labels) < len(clusters):
        print(
            f"Warning: Only {len(all_labels)} labels returned "
            f"for {len(clusters)} clusters"
        )

        all_labels.extend(
            ["Unknown Topic"] * (len(clusters) - len(all_labels))
        )

    for cluster, label in zip(clusters, all_labels):
        cluster.label = label
    print("saving now ... ")

    try:
        print(f"🧠 {algorithm}: labels BEFORE SAVE")

        for cluster in clusters:
            print(
                f"   cluster {cluster.id}: "
                f"{repr(cluster.label)}"
            )
        match algorithm:
            case "hdbscan" : 
                save_clusters(hdbscan_clusters=clusters , entity = entity)
            case "agg" :
                save_clusters(agg_clusters=clusters,entity = entity)
            case "bow" :
                save_clusters(bow_clusters=clusters , entity = entity)
    except Exception as e:
        print(f"❌ Failed to save {algorithm} clusters: {e}")
        import traceback
        traceback.print_exc()



# this below is purely for testing tho
async def main():
    
    # Create realistic test clusters with post-like content
    def create_realistic_clusters(num_clusters=3, posts_per_cluster=3, embedding_dim=384):
        clusters = []
        
        # Realistic post content (not obviously topic-labeled)
        realistic_posts = [
            # Health/Medical posts
            [
                "It can be hard to stay hopeful about the future, but through my work with the Gates Foundation, I get to see so much proof of progress that helps me stay optimistic. While the bad news can't be ignored, my trick is to search for the people doing something about it.",
                "Ratul Narain and his team developed TempWatch, a small wearable bracelet that helps detect hypothermia in newborns early so families can act quickly. It's a simple idea with the potential to save the most vulnerable babies.",
                "The data on maternal mortality is staggering, but what gives me hope is seeing innovations like mobile health clinics reaching remote villages. Every mother deserves access to safe delivery care."
            ],
            # Energy/Climate posts
            [
                "When Breakthrough Energy launched more than a decade ago, energy innovation was scarce, even as demand for cleaner and more affordable options was growing. Today, breakthroughs are emerging across the entire system.",
                "What excites me most about clean energy right now is the opportunity to close the gap between innovation and infrastructure and shape the future of human prosperity in the process.",
                "Advanced nuclear reactors have the potential to provide reliable, carbon-free electricity at scale. The NRC's recent approval of TerraPower's Wyoming project marks a significant milestone."
            ],
            # Education/Technology posts
            [
                "I've been spending time in classrooms across the country, and the shift toward personalized learning is remarkable. AI-powered tools are helping teachers meet students where they are.",
                "The internet brought information to our fingertips, but the next frontier is making that information truly useful. We need better ways to verify facts and combat misinformation.",
                "Every student deserves access to computer science education. It's not just about coding—it's about learning how to think critically and solve complex problems."
            ],
            # Agriculture/Food posts
            [
                "In sub-Saharan Africa, smallholder farmers are using mobile phones to access weather forecasts and market prices. This simple technology is transforming food security.",
                "We've made incredible progress in crop breeding, but the gap between lab and field remains too wide. Farmers need seeds that are drought-resistant and nutrient-rich.",
                "Food waste is a massive problem—nearly one-third of all food produced is never eaten. New distribution models are emerging that connect surplus food with communities in need."
            ],
            # Global Development posts
            [
                "Progress on global poverty often goes unnoticed, but the numbers are clear: the percentage of people living in extreme poverty has been cut in half over the past two decades.",
                "What works in development isn't always what's flashy. Low-cost interventions like bed nets, vaccines, and clean water have transformed public health in ways we couldn't have imagined.",
                "The next frontier in global development is climate adaptation. We need to help communities build resilience to flooding, drought, and extreme weather events."
            ]
        ]
        
        for cluster_id in range(num_clusters):
            # Create a random centroid embedding
            centroid_embedding = np.random.randn(embedding_dim).tolist()
            
            # Create chunks for this cluster
            chunks = []
            cluster_posts = realistic_posts[cluster_id % len(realistic_posts)]
            
            for post_idx, post_content in enumerate(cluster_posts[:posts_per_cluster]):
                # Generate random embedding (slightly correlated with centroid)
                chunk_embedding = np.random.randn(embedding_dim) * 0.3 + np.array(centroid_embedding) * 0.7
                
                chunk = Chunk(
                    chunk_id=post_idx + 1,
                    chunk_text=post_content,
                    chunk_embedding=chunk_embedding.tolist(),
                    article_id=cluster_id + 1,
                    position=(post_idx * 100, (post_idx + 1) * 100)
                )
                chunks.append(chunk)
            
            # Create the cluster
            cluster = Cluster(
                id=cluster_id + 1,
                centroid_embedding=centroid_embedding,
                chunks=chunks,
                entity_profile={},
                label=None,
                change_ratio=0.0
            )
            clusters.append(cluster)
        
        return clusters

    def create_many_realistic_clusters(num_clusters=25, posts_per_cluster=2, embedding_dim=384):
        clusters = []
        
        # Diverse realistic post content across many topics
        all_posts = [
            # Healthcare
            "TempWatch helps detect hypothermia in newborns early so families can act quickly.",
            "Maternal mortality is a tragedy we can solve with better access to emergency care.",
            "Vaccines have saved millions of lives, but we need to reach every community.",
            "AI is helping doctors detect diseases earlier than ever before.",
            "Mobile health clinics are bringing care to remote villages.",
            
            # Clean Energy
            "Breakthrough Energy is investing in innovative solutions to combat climate change.",
            "Solar power is now cheaper than coal in most parts of the world.",
            "Nuclear fusion could provide unlimited clean energy in our lifetime.",
            "Electric vehicles are transforming transportation and reducing emissions.",
            "Geothermal energy has immense potential that we're only beginning to tap.",
            
            # Education
            "Personalized learning powered by AI is helping students learn at their own pace.",
            "Every student deserves access to quality computer science education.",
            "Teachers need better tools to engage students and track progress.",
            "Online learning platforms are democratizing education worldwide.",
            "The future of work requires continuous learning and adaptability.",
            
            # Agriculture
            "Smallholder farmers are using mobile tech to improve crop yields.",
            "Drought-resistant seeds are helping farmers adapt to changing climates.",
            "Precision agriculture is reducing water waste and increasing efficiency.",
            "Food distribution networks need to be redesigned to reduce waste.",
            "Vertical farming could revolutionize urban food production.",
            
            # Technology
            "The internet has transformed how we work, learn, and connect with others.",
            "AI is creating new opportunities and challenges in every industry.",
            "Quantum computing could solve problems that are currently impossible.",
            "Blockchain technology is enabling new forms of trust and transparency.",
            "Data privacy and security are becoming critical concerns for society."
        ]
        
        for cluster_id in range(num_clusters):
            # Create a random centroid embedding
            centroid_embedding = np.random.randn(embedding_dim).tolist()
            
            # Create posts for this cluster
            posts = []
            # Each cluster gets related posts (same index mod)
            base_idx = cluster_id % 5
            for post_idx in range(posts_per_cluster):
                # Select related content (same topic group)
                post_content = all_posts[(cluster_id * 2 + post_idx) % len(all_posts)]
                
                # Generate random embedding (slightly correlated with centroid)
                post_embedding = np.random.randn(embedding_dim) * 0.3 + np.array(centroid_embedding) * 0.7
                
                post = Post(
                    document_key=f"post_{cluster_id}_{post_idx}",
                    title=f"Post {cluster_id + 1}",
                    author=f"User{cluster_id + 1}",
                    content=post_content,
                    published_at="2024-01-01",
                    created_at="2024-01-01",
                    updated_at="2024-01-01",
                    content_hash=sha256(f"content_{cluster_id}_{post_idx}".encode()).hexdigest(),
                    source="linkedin",
                    post_embedding=post_embedding.tolist()
                )
                posts.append(post)
            
            # Create the cluster with posts
            cluster = Cluster(
                id=cluster_id + 1,
                centroid_embedding=centroid_embedding,
                chunks=posts,
                entity_profile={},
                label=None,
                change_ratio=0.0
            )
            clusters.append(cluster)
        
        return clusters

    # TEST 1: Small number of clusters with realistic posts
    print("="*60)
    print("TEST 1: SMALL BATCH WITH REALISTIC POSTS")
    print("="*60)
    print("Creating 5 clusters with 3 realistic posts each...")
    realistic_clusters = create_realistic_clusters(num_clusters=5, posts_per_cluster=3)
    
    # Warm up the model
    print("Warming up Ollama model...")
    warmup_model()
    
    # Test labeling
    print(f"Labeling {len(realistic_clusters)} clusters...")
    print("Each cluster contains realistic social media posts")
    print("-"*60)
    
    labels_realistic = await label_clusters(realistic_clusters, max_tokens_per_request=2000)
    
    # Display results
    print("\n" + "="*60)
    print("LABELING RESULTS FOR REALISTIC POSTS:")
    print("="*60)
    print(f"Total clusters: {len(realistic_clusters)}")
    print(f"Total labels returned: {len(labels_realistic)}")
    print("-"*60)
    
    for i, (cluster, label) in enumerate(zip(realistic_clusters, labels_realistic)):
        print(f"\nCluster {i+1}: {label}")
        print(f"  Number of posts: {len(cluster.chunks)}")
        for j, chunk in enumerate(cluster.chunks[:2]):  # Show first 2 posts
            print(f"  Post {j+1}: {chunk.chunk_text[:120]}...")
    
    # TEST 2: Many clusters with realistic posts
    print("\n" + "="*60)
    print("TEST 2: MANY CLUSTERS WITH REALISTIC POSTS")
    print("="*60)
    print("Creating 25 clusters with 2 realistic posts each...")
    many_realistic = create_many_realistic_clusters(num_clusters=25, posts_per_cluster=2)
    
    print(f"Labeling {len(many_realistic)} clusters...")
    labels_many = label_clusters(many_realistic, max_tokens_per_request=1500)
    
    print("\n" + "="*60)
    print("RESULTS FOR MANY CLUSTERS:")
    print("="*60)
    print(f"Total clusters: {len(many_realistic)}")
    print(f"Total labels returned: {len(labels_many)}")
    print("-"*60)
    
    # Show first 10 results
    print("\nFirst 10 cluster labels:")
    for i in range(min(10, len(many_realistic))):
        cluster = many_realistic[i]
        label = labels_many[i] if i < len(labels_many) else "MISSING LABEL"
        sample_post = cluster.chunks[0].content if cluster.chunks else "No content"
        print(f"  Cluster {i+1}: {label}")
        print(f"    Post: {sample_post[:80]}...")
    
    # Check for missing labels
    missing_count = len(many_realistic) - len(labels_many)
    if missing_count > 0:
        print(f"\n⚠️  WARNING: {missing_count} clusters did not receive labels!")
    
    print("\n" + "="*60)
    print("TESTING COMPLETE!")
    print("="*60)
    print("\nObservations:")
    print("1. Are the labels accurate and specific to the cluster content?")
    print("2. Do any clusters get mislabeled?")
    print("3. Are the labels consistent across similar topics?")

if __name__ == "__main__":
    import numpy as np
    import asyncio
    asyncio.run(main())
 