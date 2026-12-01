import { Router } from 'express';
import type { SupplierHotel } from './types';

// Base URL used to call the mock suppliers (they live inside this same service)
export const SUPPLIER_BASE_URL = process.env.SUPPLIER_BASE_URL || `http://localhost:${process.env.PORT || 3000}`;

const supplierAHotels: SupplierHotel[] = [
  { hotelId: 'a1', name: 'Holtin', price: 6000, city: 'delhi', commissionPct: 10 },
  { hotelId: 'a2', name: 'Radison', price: 5900, city: 'delhi', commissionPct: 13 },
  { hotelId: 'a3', name: 'Taj Palace', price: 9500, city: 'delhi', commissionPct: 15 },
  { hotelId: 'a4', name: 'Lemon Tree', price: 3200, city: 'delhi', commissionPct: 8 },
  { hotelId: 'a5', name: 'Trident', price: 7000, city: 'mumbai', commissionPct: 12 },
];

const supplierBHotels: SupplierHotel[] = [
  { hotelId: 'b1', name: 'Holtin', price: 5340, city: 'delhi', commissionPct: 20 },
  { hotelId: 'b2', name: 'Radison', price: 6100, city: 'delhi', commissionPct: 11 },
  { hotelId: 'b3', name: 'The Oberoi', price: 11000, city: 'delhi', commissionPct: 18 },
  { hotelId: 'b4', name: 'Lemon Tree', price: 3500, city: 'delhi', commissionPct: 9 },
  { hotelId: 'b5', name: 'Trident', price: 6800, city: 'mumbai', commissionPct: 14 },
];

// Used to simulate a supplier being down (toggle with POST /supplierA/toggle)
const supplierIsUp: Record<string, boolean> = { A: true, B: true };

export const supplierRouter = Router();

function addSupplierRoutes(name: 'A' | 'B', hotels: SupplierHotel[]) {
  supplierRouter.get(`/supplier${name}/hotels`, (req, res) => {
    if (!supplierIsUp[name]) {
      res.status(503).json({ error: `Supplier ${name} is down` });
      return;
    }
    const city = String(req.query.city || '').toLowerCase();
    const result = hotels.filter((h) => !city || h.city === city);

    // Return hotels sorted by price, cheapest first
    result.sort((a, b) => a.price - b.price);
    res.json(result);
  });

  supplierRouter.post(`/supplier${name}/toggle`, (_req, res) => {
    supplierIsUp[name] = !supplierIsUp[name];
    res.json({ supplier: name, status: supplierIsUp[name] ? 'up' : 'down' });
  });
}

addSupplierRoutes('A', supplierAHotels);
addSupplierRoutes('B', supplierBHotels);
