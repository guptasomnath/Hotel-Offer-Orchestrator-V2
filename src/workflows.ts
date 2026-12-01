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

  const bestOffers: HotelOffer[] = [];
  const indexByName = new Map<string, number>(); // hotel name -> position in bestOffers

  for (const offer of offers) {
    const key = offer.name.toLowerCase();
    const index = indexByName.get(key);

    if (index === undefined) {
      // First time we see this hotel: add it
      indexByName.set(key, bestOffers.length);
      bestOffers.push(offer);
    } else if (offer.price < bestOffers[index].price) {
      // Seen before but this one is cheaper: replace it
      bestOffers[index] = offer;
    }
  }

  // 3. Save the final list in Redis (Redis keeps it sorted by price)
  await saveHotelsToRedis(city, bestOffers);

  return bestOffers;
}

function toOffer(hotel: SupplierHotel, supplier: string): HotelOffer {
  return { name: hotel.name, price: hotel.price, supplier, commissionPct: hotel.commissionPct };
}
