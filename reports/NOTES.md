## Cooperative Scheduling with `await asyncio.sleep(0)`


**Problem**:
when we trigger a CPU heavy task, how to still accept incoming HTTP requests when the stack is full and occupied, how to avoid refresh errors
**solid but naive solution (for this task only !):** use multiprocessing

We consider this program:
```python
async def f():
    await F1()
    await F2()


async def F1():
    await F3()
    await F4()


async def F2():
    await F5()
    await F6()


async def F3():
    do_cpu_work() # long task
    await asyncio.sleep(0)


async def F4():
    do_cpu_work() #long task
    await asyncio.sleep(0)


async def F5(): #long task
    do_cpu_work()
    await asyncio.sleep(0)


async def F6():
    do_cpu_work() # long task
    await asyncio.sleep(0)
```

the call tree represents the different states of the call stack throughout the execution

```text
                         f()
                       /     \
                     F1       F2
                    /  \     /  \
                  F3   F4   F5   F6
                  ↑    ↑    ↑    ↑
                yield yield yield yield
```




> Note that we only need to place the **await asyncio.sleep(0)** at the leaves of the execution tree

```text
Event Loop
    │
    ▼
   f()
    │
    ▼
   F1()
    │
    ▼
   F3()
    │
    ▼
CPU-heavy work
    │
    ▼
await asyncio.sleep(0)
    │
    └──────────────► Event Loop
                         │
                         ├── HTTP request
                         │
                         ├── another ready task
                         │
                         └── resume F3()
                                  │
                                  ▼
                              return to F1()
                                  │
                                  ▼
                                F4()
                                  │
                                  ▼
                             CPU-heavy work
                                  │
                                  ▼
                          await asyncio.sleep(0)
                                  │
                                  └──────► Event Loop
                                             │
                                             ▼
                                         resume F4()
                                             │
                                             ▼
                                         return to F1()
                                             │
                                             ▼
                                         return to f()
                                             │
                                             ▼
                                           F2()
                                             │
                                           ...
```
#### WITHOUT THIS APPROACH:
````text
Clustering 132 chunks...
min_cluster_size = 10
Embedding dimension: 384

Cluster summary:
Number of clusters: 3
Noise chunks: 77

Clustering 132 chunks...
min_cluster_size = 10
Embedding dimension: 384

Cluster summary:
Number of clusters: 3
Noise chunks: 77

Clustering 132 chunks...
min_cluster_size = 10
Embedding dimension: 384

Cluster summary:
Number of clusters: 3
Noise chunks: 77

INFO: 127.0.0.1:55132 - "GET /api/v1/pipeline/tracks/bm25 HTTP/1.1" 200 OK
INFO: 127.0.0.1:63642 - "GET /api/v1/pipeline/tracks/hdbscan HTTP/1.1" 200 OK
INFO: 127.0.0.1:56699 - "GET /api/v1/pipeline/tracks/aggregate HTTP/1.1" 200 OK
````

#### WITH THIS APPROACH
```text
# Reclustering starts

Clustering 132 chunks...
min_cluster_size = 10
Embedding dimension: 384

Cluster summary:
Number of clusters: 3
Noise chunks: 77

INFO: 127.0.0.1:55132 - "GET /api/v1/pipeline/tracks/bm25 HTTP/1.1" 200 OK
INFO: 127.0.0.1:63642 - "GET /api/v1/pipeline/tracks/hdbscan HTTP/1.1" 200 OK

Clustering 132 chunks...
min_cluster_size = 10
Embedding dimension: 384

Cluster summary:
Number of clusters: 3
Noise chunks: 77

INFO: 127.0.0.1:56699 - "GET /api/v1/pipeline/tracks/aggregate HTTP/1.1" 200 OK
INFO: 127.0.0.1:57386 - "GET /api/v1/visualization/get_entities HTTP/1.1" 200 OK

Clustering 132 chunks...
min_cluster_size = 10
Embedding dimension: 384

Cluster summary:
Number of clusters: 3
Noise chunks: 77

INFO: 127.0.0.1:59732 - "GET /api/v1/visualization/get_entities HTTP/1.1" 200 OK
```
#### CONCLUSION
```text
WITHOUT:

CPU work ██████████████████████████████████████
                            │
                            ▼
                    HTTP requests


WITH:

CPU work ███████
          │
          ▼
       yield ──► HTTP request
          │
          ▼
CPU work ███████
          │
          ▼
       yield ──► HTTP request
          │
          ▼
CPU work ███████
          │
          ▼
       yield ──► HTTP request
```
The objective is not to reduce the total CPU time of reclustering. It is to bound the amount of uninterrupted CPU work between opportunities for the event loop to service other tasks, particularly incoming HTTP requests.

---
## Optimizing Cluster Labeling via LLM Calls

Cluster labeling is performed using a local LLM. Since each cluster needs a
human-readable label, naively making one LLM call per cluster would create a
large number of sequential inference calls.

The labeling stage therefore uses two complementary optimizations:

1. **Batch multiple clusters into a single LLM call.**
2. **Run the labeling process independently from the main clustering flow.**

---

### 1. Batch Labeling

Instead of sending one request for every cluster:

```text
Cluster 1 ──► LLM call
Cluster 2 ──► LLM call
Cluster 3 ──► LLM call
Cluster 4 ──► LLM call
...
```
mutliple clusters are grouped in a single prompt

```text
                 ┌──────────────────────────┐
                 │          Prompt          │
                 │   CONTEXT                │
                 │ TEXT1                    │
                 │ // cluster 1 text        │
                 │                          │
                 │ TEXT2                    │
                 │ // cluster 2 text        │
                 │                          │
                 │ TEXT3                    │
                 │ // cluster 3 text        │
                 │                          │
                 │ ...                      │
                 └────────────┬─────────────┘
                              │
                              ▼
                             LLM
                              │
                              ▼
              ["label 1", "label 2", "label 3", ...]

```
a prompt must have max 8 clusters to label and shouldnt occupy more than 1000 tokens
example:
Cluster 1 → 180 tokens
Cluster 2 → 210 tokens
Cluster 3 → 140 tokens
Cluster 4 → 230 tokens
Cluster 5 → 190 tokens

Total = 950 tokens

→ 5 clusters can be sent together

### 2.Fire-and-Forget Cluster Labeling

Cluster labeling is deliberately separated from the clustering operation itself.

The clustering pipeline only needs to determine and persist the cluster
structure. Generating a human-readable label for each cluster requires local
LLM inference and can therefore take significantly longer than the actual
cluster creation.

Instead of making reclustering wait for every label:

```text
                 RECLUSTERING
                      │
                      ▼
               clusters created
                      │
                      ▼
                save clusters
                      │
          ┌───────────┴───────────┐
          │                       │
          ▼                       ▼
      API/UI can serve      fire-and-forget
       cluster structure        labeling
                                  │
                                  ▼
                              local LLM
                                  │
                                  ▼
                      save labels in the files
```