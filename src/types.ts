// A hotel as returned by a supplier
export type SupplierHotel = {
  hotelId: string;
  name: string;
  price: number;
  city: string;
  commissionPct: number;
};

// A hotel as returned by our API (best offer per hotel)
export type HotelOffer = {
  name: string;
  price: number;
  supplier: string;
  commissionPct: number;
};
