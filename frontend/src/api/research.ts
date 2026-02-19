import api from "./client";
import type {
  ResearchItem,
  ResearchItemCreate,
  ResearchItemUpdate,
  SECFetchResponse,
  CIKLookupResponse,
} from "../types";

export async function listResearchItems(
  dealId: number,
  params?: {
    research_type?: string;
    q?: string;
    sort?: string;
    direction?: string;
  },
): Promise<ResearchItem[]> {
  const { data } = await api.get<ResearchItem[]>(`/research/${dealId}`, {
    params,
  });
  return data;
}

export async function getTypeCounts(
  dealId: number,
): Promise<Record<string, number>> {
  const { data } = await api.get<Record<string, number>>(
    `/research/${dealId}/type-counts`,
  );
  return data;
}

export async function getResearchItem(
  itemId: number,
): Promise<ResearchItem> {
  const { data } = await api.get<ResearchItem>(`/research/item/${itemId}`);
  return data;
}

export async function createResearchItem(
  dealId: number,
  payload: ResearchItemCreate,
): Promise<ResearchItem> {
  const { data } = await api.post<ResearchItem>(
    `/research/${dealId}`,
    payload,
  );
  return data;
}

export async function updateResearchItem(
  itemId: number,
  payload: ResearchItemUpdate,
): Promise<ResearchItem> {
  const { data } = await api.patch<ResearchItem>(
    `/research/item/${itemId}`,
    payload,
  );
  return data;
}

export async function deleteResearchItem(itemId: number): Promise<void> {
  await api.delete(`/research/item/${itemId}`);
}

/** Fetch SEC EDGAR filings for a deal (target + acquirer). */
export async function fetchSecFilings(
  dealId: number,
): Promise<SECFetchResponse> {
  const { data } = await api.post<SECFetchResponse>(
    `/research/${dealId}/fetch-sec`,
  );
  return data;
}

/** Look up SEC CIK for a Bloomberg ticker. */
export async function lookupCIK(
  ticker: string,
): Promise<CIKLookupResponse> {
  const { data } = await api.get<CIKLookupResponse>(
    `/research/cik-lookup/${encodeURIComponent(ticker)}`,
  );
  return data;
}
