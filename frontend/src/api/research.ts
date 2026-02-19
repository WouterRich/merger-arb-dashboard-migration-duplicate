import api from "./client";
import type {
  ResearchItem,
  ResearchItemCreate,
  ResearchItemUpdate,
} from "../types";

export async function listResearchItems(
  dealId: number,
  researchType?: string,
): Promise<ResearchItem[]> {
  const { data } = await api.get<ResearchItem[]>(`/research/${dealId}`, {
    params: researchType ? { research_type: researchType } : undefined,
  });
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
    `/research/${itemId}`,
    payload,
  );
  return data;
}

export async function deleteResearchItem(itemId: number): Promise<void> {
  await api.delete(`/research/${itemId}`);
}
