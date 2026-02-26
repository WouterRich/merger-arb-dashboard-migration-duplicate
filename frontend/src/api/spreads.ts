import api from "./client";
import type {
  DealPrice,
  DealPriceCreate,
  FundRate,
  FundRateCreate,
  FundSettings,
  FundSettingsUpdate,
  MoverRow,
  SparklinePoint,
  SpreadTerms,
  SpreadTermsCreate,
  SpreadsOverview,
} from "../types";

// ── Spreads overview ────────────────────────────────────────────

export async function getSpreadsOverview(): Promise<SpreadsOverview> {
  const { data } = await api.get<SpreadsOverview>("/spreads/overview");
  return data;
}

// ── Spread terms ────────────────────────────────────────────────

export async function getSpreadTerms(dealId: number): Promise<SpreadTerms> {
  const { data } = await api.get<SpreadTerms>(`/spreads/terms/${dealId}`);
  return data;
}

export async function upsertSpreadTerms(
  dealId: number,
  payload: SpreadTermsCreate,
): Promise<SpreadTerms> {
  const { data } = await api.put<SpreadTerms>(
    `/spreads/terms/${dealId}`,
    payload,
  );
  return data;
}

export async function deleteSpreadTerms(dealId: number): Promise<void> {
  await api.delete(`/spreads/terms/${dealId}`);
}

export async function quickUpdateTerms(
  dealId: number,
  field: string,
  value: string | null,
): Promise<SpreadTerms> {
  const { data } = await api.patch<SpreadTerms>(
    `/spreads/terms/${dealId}/quick`,
    null,
    { params: { field, value } },
  );
  return data;
}

// ── Prices ──────────────────────────────────────────────────────

export async function submitPrices(
  dealId: number,
  payload: DealPriceCreate,
): Promise<DealPrice> {
  const { data } = await api.post<DealPrice>(
    `/spreads/prices/${dealId}`,
    payload,
  );
  return data;
}

export async function getPriceHistory(
  dealId: number,
  limit?: number,
): Promise<DealPrice[]> {
  const { data } = await api.get<DealPrice[]>(`/spreads/prices/${dealId}`, {
    params: { limit },
  });
  return data;
}

// ── Fund settings ───────────────────────────────────────────────

export async function getFundSettings(): Promise<FundSettings> {
  const { data } = await api.get<FundSettings>("/spreads/fund-settings");
  return data;
}

export async function updateFundSettings(
  payload: FundSettingsUpdate,
): Promise<FundSettings> {
  const { data } = await api.put<FundSettings>(
    "/spreads/fund-settings",
    payload,
  );
  return data;
}

// ── Fund rates ──────────────────────────────────────────────────

export async function listFundRates(rateType?: string): Promise<FundRate[]> {
  const { data } = await api.get<FundRate[]>("/spreads/fund-rates", {
    params: rateType ? { rate_type: rateType } : undefined,
  });
  return data;
}

export async function createFundRate(
  payload: FundRateCreate,
): Promise<FundRate> {
  const { data } = await api.post<FundRate>("/spreads/fund-rates", payload);
  return data;
}

export async function updateFundRate(
  rateId: number,
  payload: FundRateCreate,
): Promise<FundRate> {
  const { data } = await api.put<FundRate>(
    `/spreads/fund-rates/${rateId}`,
    payload,
  );
  return data;
}

export async function deleteFundRate(rateId: number): Promise<void> {
  await api.delete(`/spreads/fund-rates/${rateId}`);
}

// ── Sparkline + Movers ───────────────────────────────────────────

export async function getSparkline(
  dealId: number,
  limit = 60,
): Promise<SparklinePoint[]> {
  const { data } = await api.get<SparklinePoint[]>(
    `/spreads/sparkline/${dealId}`,
    { params: { limit } },
  );
  return data;
}

export async function getMovers(): Promise<MoverRow[]> {
  const { data } = await api.get<MoverRow[]>("/spreads/movers");
  return data;
}
