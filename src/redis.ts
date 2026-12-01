import { createClient } from 'redis';
import type { HotelOffer } from './types';

export const redis = createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
redis.on('error', (err) => console.error('Redis error:', err.message));

const keyFor = (city: string) => `hotels:${city}`;

// Hotels are stored in a sorted set with price as the score,
// so Redis itself can filter by price range.
export async function saveHotels(city: string, hotels: HotelOffer[]) {
  const key = keyFor(city);
  await redis.del(key);
  if (hotels.length > 0) {
    await redis.zAdd(key, hotels.map((h) => ({ score: h.price, value: JSON.stringify(h) })));
  }
}

// min / max can be numbers or '-inf' / '+inf'
export async function getHotelsByPrice(city: string, min: number | string, max: number | string): Promise<HotelOffer[]> {
  const items = await redis.zRangeByScore(keyFor(city), min, max);
  return items.map((item) => JSON.parse(item));
}
