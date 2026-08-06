import json , uuid, pika , re


def validate_input(source: str, targets: list[str]):
    # 1. Assert type signatures
    assert isinstance(source, str), f"source must be a str, got {type(source).__name__}"
    assert isinstance(targets, list) and all(isinstance(t, str) for t in targets), \
        f"targets must be a list[str], got {type(targets).__name__}"

    # 2. Assert source is valid
    allowed_sources = ["linkedin", "facebook", "web_search", "rss"]
    assert source in allowed_sources, f"Invalid source '{source}'."

    # General URL format validator
    url_pattern = re.compile(
        r'^(https?://)?'  # http:// or https:// (optional)
        r'([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}'  # domain name
        r'(:\d+)?'  # port (optional)
        r'(/.*)?$',  # path/query (optional)
        re.IGNORECASE
    )

    # 3. Validate each target in the list
    for target in targets:
        if source in ["linkedin", "facebook"]:
            # Block URL formats entirely for social profiles
            www_pattern = re.compile(rf'^https?://(?:www\.)?{source}\.com', re.IGNORECASE)
            assert not www_pattern.match(target), (
                f"Target '{target}' for {source} should not be a URL, simply provide the profile name"
            )

        elif source == "web_search":
            # Ensure each target is a valid URL format
            assert url_pattern.match(target) is not None, (
                f"Target '{target}' is not a valid URL format for web_search"
            )




def send_scrape_task_and_wait(source: str, targets: list[str]):
    #validate_input(source , targets)
    connection = pika.BlockingConnection(pika.ConnectionParameters('localhost' , port=5672))
    channel = connection.channel()

    exchange_name = 'scrape_exchange'
    channel.exchange_declare(exchange=exchange_name, exchange_type='topic')

    # 1. Create a temporary, unique response queue for this client
    result = channel.queue_declare(queue='', exclusive=True)
    reply_queue = result.method.queue

    # Track unique correlation ID to match request with response
    corr_id = str(uuid.uuid4())
    response_payload = None

    # Define handling for the reply message
    def on_response(ch, method, props, body):
        nonlocal response_payload
        if props.correlation_id == corr_id:
            response_payload = json.loads(body.decode())

    # Listen on the reply queue
    channel.basic_consume(
        queue=reply_queue,
        on_message_callback=on_response,
        auto_ack=True
    )

    # 2. Publish task with reply_to and correlation_id in properties
    routing_key = f"scrape.{source}"
    payload = {"source": source, "targets": targets}

    print(f" [Python] Sending '{routing_key}' task. Waiting for response...")
    channel.basic_publish(
        exchange=exchange_name,
        routing_key=routing_key,
        properties=pika.BasicProperties(
            reply_to=reply_queue,
            correlation_id=corr_id,
        ),
        body=json.dumps(payload)
    )

    # 3. Block until response arrives
    while response_payload is None:
        connection.process_data_events()
        
    connection.close()
    return response_payload
    

if __name__ == "__main__":
    send_scrape_task_and_wait(source="linkedin", targets=['williamhgates'])







