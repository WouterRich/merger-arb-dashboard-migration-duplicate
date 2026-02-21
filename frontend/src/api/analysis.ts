import api from "./client";
import type {
  CustomPrompt,
  CustomPromptUpdate,
  DealAnalysis,
} from "../types";

export async function getAnalysis(
  dealId: number,
): Promise<DealAnalysis | null> {
  const { data } = await api.get<DealAnalysis | null>(
    `/analysis/${dealId}`,
  );
  return data;
}

export async function saveAnalysis(
  dealId: number,
  analysisText: string,
  analysisFilePath?: string | null,
): Promise<DealAnalysis> {
  const { data } = await api.put<DealAnalysis>(`/analysis/${dealId}`, null, {
    params: {
      analysis_text: analysisText,
      analysis_file_path: analysisFilePath ?? undefined,
    },
  });
  return data;
}

export async function uploadAnalysisFile(
  dealId: number,
  file: File,
): Promise<DealAnalysis> {
  const formData = new FormData();
  formData.append("file", file);
  const { data } = await api.post<DealAnalysis>(
    `/analysis/${dealId}/upload`,
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return data;
}

/** Returns the URL to view the analysis file inline (for iframe/embed). */
export function analysisFileUrl(dealId: number): string {
  const baseUrl = api.defaults.baseURL ?? "/api/v1";
  return `${baseUrl}/analysis/${dealId}/file`;
}

export async function listPrompts(): Promise<CustomPrompt[]> {
  const { data } = await api.get<CustomPrompt[]>("/prompts");
  return data;
}

export async function getPrompt(promptKey: string): Promise<CustomPrompt> {
  const { data } = await api.get<CustomPrompt>(`/prompts/${promptKey}`);
  return data;
}

export async function updatePrompt(
  promptKey: string,
  payload: CustomPromptUpdate,
): Promise<CustomPrompt> {
  const { data } = await api.patch<CustomPrompt>(
    `/prompts/${promptKey}`,
    payload,
  );
  return data;
}

/** Download the AI export ZIP for a deal. Opens browser download dialog. */
export function exportDeal(dealId: number): void {
  const baseUrl = api.defaults.baseURL ?? "/api/v1";
  window.open(`${baseUrl}/export/${dealId}`, "_blank");
}
