import api from "./client";
import type { Deal, DealCreate, DealListResponse, DealUpdate } from "../types";

export async function listDeals(params?: {
  status?: string;
  region?: string;
}): Promise<DealListResponse> {
  const { data } = await api.get<DealListResponse>("/deals", { params });
  return data;
}

export async function getDeal(dealId: number): Promise<Deal> {
  const { data } = await api.get<Deal>(`/deals/${dealId}`);
  return data;
}

export async function createDeal(payload: DealCreate): Promise<Deal> {
  const { data } = await api.post<Deal>("/deals", payload);
  return data;
}

export async function updateDeal(
  dealId: number,
  payload: DealUpdate,
): Promise<Deal> {
  const { data } = await api.patch<Deal>(`/deals/${dealId}`, payload);
  return data;
}

export async function deleteDeal(dealId: number): Promise<void> {
  await api.delete(`/deals/${dealId}`);
}
