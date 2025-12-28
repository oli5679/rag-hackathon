import type { Listing, ListingWithScore } from '../types';

const weeklyToMonthly = (weeklyPrice: number): number =>
  Math.round((weeklyPrice * 52) / 12);

export const normalizeRent = (listing: Listing): ListingWithScore => {
  const summary = (listing.summary || '').toLowerCase();
  const isWeekly =
    summary.includes('pw') ||
    summary.includes('per week') ||
    summary.includes('/week');
  const price = listing.price || 0;

  return {
    ...listing,
    price: isWeekly ? weeklyToMonthly(price) : price,
    priceLabel: isWeekly
      ? `£${price}pw (£${weeklyToMonthly(price)}/mo)`
      : `£${price}/month`,
  };
};
