import { proxyActivities, log, ApplicationFailure } from '@temporalio/workflow';
import type * as activities from './activities';
import type { HotelOffer, SupplierHotel } from './types';

const { fetchSupplierHotels, saveHotelsToRedis } = proxyActivities<typeof activities>({
  startToCloseTimeout: '5 seconds',
  retry: { maximumAttempts: 2 },
});

export async function hotelOffersWorkflow(city: string): Promise<HotelOffer[]> {
  // 1. Call both suppliers in parallel. If one fails, continue with the other.
  const [resultA, resultB] = await Promise.allSettled([
    fetchSupplierHotels('A', city),
    fetchSupplierHotels('B', city),
  ]);

  if (resultA.status === 'rejected' && resultB.status === 'rejected') {
    throw ApplicationFailure.nonRetryable('Both suppliers are down');
  }
  if (resultA.status === 'rejected') log.warn('Supplier A failed, using Supplier B only');
  if (resultB.status === 'rejected') log.warn('Supplier B failed, using Supplier A only');

  const hotelsA = resultA.status === 'fulfilled' ? resultA.value : [];
  const hotelsB = resultB.status === 'fulfilled' ? resultB.value : [];

  // 2. De-duplicate by hotel name, keeping the cheaper offer
  const offers = [...hotelsA.map((h) => toOffer(h, 'Supplier A')), ...hotelsB.map((h) => toOffer(h, 'Supplier B'))];

  const bestByName = new Map<string, HotelOffer>();
  for (const offer of offers) {
    const key = offer.name.toLowerCase();
    const current = bestByName.get(key);
    if (!current || offer.price < current.price) {
      bestByName.set(key, offer);
    }
  }

  const bestOffers = [...bestByName.values()].sort((a, b) => a.price - b.price);

  // 3. Save the final list in Redis
  await saveHotelsToRedis(city, bestOffers);

  return bestOffers;
}

function toOffer(hotel: SupplierHotel, supplier: string): HotelOffer {
  return { name: hotel.name, price: hotel.price, supplier, commissionPct: hotel.commissionPct };
}
