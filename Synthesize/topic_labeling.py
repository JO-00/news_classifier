from data_structures import Cluster
import requests


OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL = "qwen2.5:3b"


def call_ollama(prompt: str) -> str:
    response = requests.post(
        OLLAMA_URL,
        json={
            "model": MODEL,
            "prompt": prompt,
            "stream": False
        }
    )

    response.raise_for_status()

    return response.json()["response"].strip()



def label_clusters(
    clusters: list[Cluster]
):

    topics = {}

    for cluster in clusters:

        # Give the model enough context without flooding it
        cluster_text = "\n\n".join(
            chunk.chunk_text[:500]
            for chunk in cluster.chunks
        )

        prompt = f"""
            You are a topic labeling system.

            The following text fragments belong to the same semantic cluster.

            Generate a short topic label that describes the common subject.

            Rules:
            - Return only the label.
            - Maximum 6 words.
            - Do not use generic words like "news", "article", "information", "content".
            - Do not repeat exact long phrases from the text.
            - Be specific enough to distinguish this cluster from others.

            Fragments:

            {cluster_text}

            Topic:
            """

        topic = call_ollama(prompt)

        cluster.label = topic