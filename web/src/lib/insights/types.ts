export interface DailyViews {
  /** YYYY-MM-DD (IST) */
  date: string;
  views: number;
}

export interface TopDish {
  name: string;
  quantity: number;
}

export interface OwnerInsights {
  /** Last 30 IST days, oldest first. */
  daily: DailyViews[];
  views: { today: number; last7: number; prev7: number; last30: number };
  /** Orders that weren't declined or cancelled, last 30 days. */
  orders: { count: number; revenue: number; currency: string };
  topDishes: TopDish[];
}
