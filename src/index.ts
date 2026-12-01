import express from 'express';
import { Client, Connection } from '@temporalio/client';
import { NativeConnection, Worker } from '@temporalio/worker';
import * as activities from './activities';
import { hotelOffersWorkflow } from './workflows';
import { supplierRouter, SUPPLIER_BASE_URL } from './suppliers';
import { redis, getHotelsByPrice } from './redis';

const PORT = Number(process.env.PORT || 3000);
const TEMPORAL_ADDRESS = process.env.TEMPORAL_ADDRESS || 'localhost:7233';
const TASK_QUEUE = 'hotel-offers';

async function main() {
  await redis.connect();

  // The Temporal worker runs in the same process as the API to keep things simple
  const worker = await Worker.create({
    connection: await NativeConnection.connect({ address: TEMPORAL_ADDRESS }),
    taskQueue: TASK_QUEUE,
    workflowsPath: require.resolve('./workflows'),
    activities,
  });
  worker.run().catch((err) => {
    console.error('Temporal worker stopped:', err);
    process.exit(1);
  });

  const temporal = new Client({ connection: await Connection.connect({ address: TEMPORAL_ADDRESS }) });

  const app = express();
  app.use(supplierRouter);

  // GET /api/hotels?city=delhi&minPrice=3000&maxPrice=6000
  app.get('/api/hotels', async (req, res) => {
    const city = String(req.query.city || '').trim().toLowerCase();
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : '-inf';
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : '+inf';

    if (!city) {
      res.status(400).json({ error: 'city is required' });
      return;
    }
    if (Number.isNaN(minPrice) || Number.isNaN(maxPrice)) {
      res.status(400).json({ error: 'minPrice and maxPrice must be numbers' });
      return;
    }

    try {
      // Run the workflow: fetch suppliers, de-duplicate, save to Redis
      await temporal.workflow.execute(hotelOffersWorkflow, {
        taskQueue: TASK_QUEUE,
        workflowId: `hotels-${city}-${Date.now()}`,
        args: [city],
      });

      // Read back from Redis, filtered by price
      const hotels = await getHotelsByPrice(city, minPrice, maxPrice);
      res.json(hotels);
    } catch (err) {
      console.error('Failed to get hotels:', err);
      res.status(502).json({ error: 'Could not fetch hotel offers from suppliers' });
    }
  });

  // Health of both suppliers (and Redis)
  app.get('/health', async (_req, res) => {
    const check = async (supplier: string) => {
      try {
        const r = await fetch(`${SUPPLIER_BASE_URL}/supplier${supplier}/hotels`);
        return r.ok ? 'up' : 'down';
      } catch {
        return 'down';
      }
    };

    const supplierA = await check('A');
    const supplierB = await check('B');
    const redisStatus = redis.isReady ? 'up' : 'down';
    const healthy = supplierA === 'up' && supplierB === 'up' && redisStatus === 'up';

    res.status(healthy ? 200 : 503).json({
      status: healthy ? 'ok' : 'degraded',
      supplierA,
      supplierB,
      redis: redisStatus,
    });
  });

  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
}

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
