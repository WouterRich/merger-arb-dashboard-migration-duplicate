/** Deal types — mirrors backend app/api/schemas/deal.py */

export interface Deal {
  id: number;
  target_ticker: string | null;
  target_cik: string | null;
  target_company: string;
  acquirer_ticker: string | null;
  acquirer_cik: string | null;
  acquirer_company: string | null;
  deal_price: number | null;
  deal_currency: string;
  cash_per_share: number | null;
  exchange_ratio: number | null;
  deal_type: string;
  cvr: string;
  spread_on_break: number | null;
  announcement_date: string | null;
  expected_close_date: string | null;
  status: string;
  region: string;
  risk_flag: string | null;
  investment_thesis: string | null;
  notes: string | null;
  target_last_price: number | null;
  acquirer_last_price: number | null;
  last_sec_fetch: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface DealListResponse {
  items: Deal[];
  total: number;
}

export interface DealCreate {
  target_ticker?: string | null;
  target_cik?: string | null;
  target_company: string;
  acquirer_ticker?: string | null;
  acquirer_cik?: string | null;
  acquirer_company?: string | null;
  deal_price?: number | null;
  deal_currency?: string;
  cash_per_share?: number | null;
  exchange_ratio?: number | null;
  deal_type?: string;
  cvr?: string;
  spread_on_break?: number | null;
  announcement_date?: string | null;
  expected_close_date?: string | null;
  status?: string;
  region?: string;
  risk_flag?: string | null;
  investment_thesis?: string | null;
  notes?: string | null;
}

export type DealUpdate = Partial<DealCreate>;

export type DealStatus = "active" | "closed" | "terminated" | "pending";
export type DealRegion = "NA" | "EU" | "APAC" | "OTHER";
export type DealType = "cash" | "stock" | "combo";
