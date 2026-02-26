/** Spread types — mirrors backend app/api/schemas/spread.py */

export interface SpreadTerms {
  id: number;
  deal_id: number;
  exchange_code: string | null;
  iso_domicile: string | null;
  cash_terms: number | null;
  stock_terms: number | null;
  acquirer_ticker: string | null;
  cvr_value: number | null;
  collar_lower: number | null;
  collar_lower_ratio: number | null;
  collar_upper: number | null;
  collar_upper_ratio: number | null;
  dividend_target: number | null;
  div_frequency_target: number | null;
  next_div_date_target: string | null;
  dividend_acquirer: number | null;
  div_frequency_acq: number | null;
  next_div_date_acq: string | null;
  borrow_cost_ann: number;
  scaling: number;
  price_override_target: number | null;
  price_override_acquirer: number | null;
}

export interface SpreadTermsCreate {
  exchange_code?: string | null;
  iso_domicile?: string | null;
  cash_terms?: number | null;
  stock_terms?: number | null;
  acquirer_ticker?: string | null;
  cvr_value?: number | null;
  collar_lower?: number | null;
  collar_lower_ratio?: number | null;
  collar_upper?: number | null;
  collar_upper_ratio?: number | null;
  dividend_target?: number | null;
  div_frequency_target?: number | null;
  next_div_date_target?: string | null;
  dividend_acquirer?: number | null;
  div_frequency_acq?: number | null;
  next_div_date_acq?: string | null;
  borrow_cost_ann?: number;
  scaling?: number;
  price_override_target?: number | null;
  price_override_acquirer?: number | null;
}

export interface DealPrice {
  id: number;
  deal_id: number;
  price_date: string;
  target_price: number | null;
  acquirer_price: number | null;
  source: string;
}

export interface DealPriceCreate {
  target_price?: number | null;
  acquirer_price?: number | null;
  source?: string;
  price_date?: string | null;
}

export interface FundSettings {
  id: number;
  fund_size: number;
  risk_per_deal: number;
  base_currency: string;
}

export interface FundSettingsUpdate {
  fund_size: number;
  risk_per_deal: number;
  base_currency: string;
}

export interface FundRate {
  id: number;
  rate_type: string;
  region_code: string;
  label: string;
  value: number;
}

export interface FundRateCreate {
  rate_type: string;
  region_code: string;
  label?: string;
  value: number;
}

export interface SpreadRow {
  deal_id: number;
  target_ticker: string | null;
  deal_type: string;
  acquirer_ticker: string | null;
  status: string | null;
  region: string | null;
  deal_currency: string | null;
  announcement_date: string | null;
  expected_close_date: string | null;
  spread_on_break: number | null;
  risk_flag: string | null;
  target_px: number | null;
  acquirer_px: number | null;
  px_date: string | null;
  using_override_target: boolean;
  using_override_acquirer: boolean;
  scaling: number;
  deal_value: number | null;
  gross_spread: number | null;
  gross_pct: number | null;
  ann_gross: number | null;
  net_spread: number | null;
  net_pct: number | null;
  ann_net: number | null;
  downside: number | null;
  down_pct: number | null;
  impl_prob: number | null;
  days: number | null;
  fx_rate: number | null;
  risk_eur: number | null;
  max_shares: number | null;
  scaled_shares: number | null;
  gain_eur: number | null;
  carry_funding_cost: number | null;
  carry_borrow_cost: number | null;
  carry_div_target_net: number | null;
  carry_div_acq_net: number | null;
}

export interface SpreadsTotals {
  gain_eur: number;
  risk_eur: number;
  count: number;
  avg_ann_net: number | null;
  avg_ann_gross: number | null;
  avg_impl_prob: number | null;
}

export interface DealWithoutTerms {
  id: number;
  target_ticker: string | null;
  target_company: string;
}

export interface SpreadsOverview {
  spreads: SpreadRow[];
  totals: SpreadsTotals;
  deals_without_terms: DealWithoutTerms[];
}

export interface SparklinePoint {
  price_date: string;
  ann_gross: number | null;
}

export interface MoverRow {
  deal_id: number;
  target_ticker: string | null;
  status: string | null;
  current_ann_gross: number | null;
  delta_1d: number | null;
  delta_1w: number | null;
  delta_1m: number | null;
  px_date: string | null;
}
