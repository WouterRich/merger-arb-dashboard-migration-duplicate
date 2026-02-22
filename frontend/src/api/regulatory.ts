import api from "./client";
import type {
  JurisdictionPreset,
  RegulatoryFiling,
  RegulatoryFilingCreate,
  RegulatoryFilingUpdate,
} from "../types";

export async function listRegulatoryFilings(params?: {
  deal_id?: number;
  status?: string;
}): Promise<RegulatoryFiling[]> {
  const { data } = await api.get<RegulatoryFiling[]>("/regulatory", {
    params,
  });
  return data;
}

export async function createRegulatoryFiling(
  payload: RegulatoryFilingCreate,
): Promise<RegulatoryFiling> {
  const { data } = await api.post<RegulatoryFiling>("/regulatory", payload);
  return data;
}

export async function updateRegulatoryFiling(
  filingId: number,
  payload: RegulatoryFilingUpdate,
): Promise<RegulatoryFiling> {
  const { data } = await api.patch<RegulatoryFiling>(
    `/regulatory/${filingId}`,
    payload,
  );
  return data;
}

export async function deleteRegulatoryFiling(filingId: number): Promise<void> {
  await api.delete(`/regulatory/${filingId}`);
}

export async function listJurisdictions(): Promise<JurisdictionPreset[]> {
  const { data } = await api.get<JurisdictionPreset[]>(
    "/regulatory/jurisdictions",
  );
  return data;
}
