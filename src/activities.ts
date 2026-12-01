import { log } from '@temporalio/activity';
import { SUPPLIER_BASE_URL } from './suppliers';
import { saveHotels } from './redis';
import type { HotelOffer, SupplierHotel } from './types';

// Calls one mock supplier and returns its hotels for the city
export async function fetchSupplierHotels(supplier: 'A' | 'B', city: string): Promise<SupplierHotel[]> {
  log.info(`Fetching hotels from Supplier ${supplier}`, { city });

  const res = await fetch(`${SUPPLIER_BASE_URL}/supplier${supplier}/hotels?city=${encodeURIComponent(city)}`);
  if (!res.ok) {
    throw new Error(`Supplier ${supplier} returned status ${res.status}`);
  }

  const hotels = (await res.json()) as SupplierHotel[];
  log.info(`Supplier ${supplier} returned ${hotels.length} hotels`);
  return hotels;
}

// Saves the final de-duplicated list in Redis
export async function saveHotelsToRedis(city: string, hotels: HotelOffer[]): Promise<void> {
  await saveHotels(city, hotels);
  log.info(`Saved ${hotels.length} hotels to Redis`, { city });
}
