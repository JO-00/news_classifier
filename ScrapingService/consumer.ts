import amqp from 'amqplib';
import { linkedin_scraper } from './linkedin/main_scraper';
import {facebook_scraper} from './facebook/main_scraper'
import { assert } from 'console';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function startConsumer() {
  const connection = await amqp.connect('amqp://localhost');
  const channel = await connection.createChannel();

  const exchangeName = 'scrape_exchange';
  const queueName = 'scraping_queue';

  await channel.assertExchange(exchangeName, 'topic', { durable: false });
  const q = await channel.assertQueue(queueName, { durable: false });

  const bindingPattern = 'scrape.#';
  await channel.bindQueue(q.queue, exchangeName, bindingPattern);

  // 🎯 CRITICAL FIX: Limit worker to 1 active task at a time!
  await channel.prefetch(1);

  console.log(` [*] Waiting for messages on '${bindingPattern}'...`);

  channel.consume(q.queue, async (msg) => {
    if (msg !== null) {
      try {
        let message = msg.content;
        let content: Record<string, string> = JSON.parse(message.toString());
        console.log(` [TS] Processing task for source: ${content["source"]}`);

        await route(content);

        // Extract return address details
        const replyTo = msg.properties.replyTo;
        const correlationId = msg.properties.correlationId;

        // Send reply if Python requested one
        if (replyTo && correlationId) {
          const response = { status: 'done', message: 'Scraping completed' };

          channel.sendToQueue(
            replyTo,
            Buffer.from(JSON.stringify(response)),
            { correlationId }
          );

          console.log(` [TS] Sent 'done' response back to Python.`);
        }
      } catch (error) {
        console.error(` [TS] Error processing task:`, error);
      } finally {
        // Always ack the message so the queue moves on to the next item
        channel.ack(msg);
      }
    }
  });
}

const router: Record<string, Function> = {
  'linkedin': linkedin_scraper,
  'facebook' : facebook_scraper
};

async function route(content: Record<string, string>) {
  const INFORMATION_SOURCE = content["source"];
  console.log("INFORMATION_SOURCE = " + INFORMATION_SOURCE);
  
  if (!router[INFORMATION_SOURCE]) {
    throw new Error(`Unsupported information source: ${INFORMATION_SOURCE}`);
  }

  let count = 0;
  const maxRetries = 3;

  while (count < maxRetries) {
    try {
      await router[INFORMATION_SOURCE](content["targets"]);
      return; // 🎯 Exit immediately on success
    } catch (err) {
      count += 1;
      console.log(`Error running scraper, retry ${count}/${maxRetries}:`, err);
      if (count < maxRetries) {
        await sleep(2000); // Optional: wait before retrying
      }
    }
  }

  throw new Error(`Task failed after ${maxRetries} attempts.`);
}

startConsumer().catch(console.error);