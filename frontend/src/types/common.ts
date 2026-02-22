/** Common types — mirrors backend app/api/schemas/common.py */

export interface ResearchItem {
  id: number;
  deal_id: number;
  title: string;
  research_type: string;
  url: string | null;
  text_content: string | null;
  filing_type: string | null;
  filing_description: string | null;
  accession_number: string | null;
  date_published: string | null;
  source_name: string | null;
  file_path: string | null;
  file_type: string | null;
  file_size: number | null;
  date_added: string | null;
}

export interface ResearchItemCreate {
  title: string;
  research_type: string;
  url?: string | null;
  text_content?: string | null;
  filing_type?: string | null;
  filing_description?: string | null;
  accession_number?: string | null;
  date_published?: string | null;
  source_name?: string | null;
}

export type ResearchItemUpdate = Partial<ResearchItemCreate>;

export interface CalendarEvent {
  id: number;
  deal_id: number;
  event_date: string;
  event_title: string;
  event_type: string | null;
  description: string | null;
  source: string | null;
  source_id: number | null;
  created_at: string | null;
  target_ticker: string | null;
  target_company: string | null;
}

export interface CalendarEventCreate {
  deal_id: number;
  event_date: string;
  event_title: string;
  event_type?: string | null;
  description?: string | null;
  source?: string | null;
  source_id?: number | null;
}

export type CalendarEventUpdate = Partial<
  Omit<CalendarEventCreate, "deal_id">
>;

export interface RegulatoryFiling {
  id: number;
  deal_id: number;
  jurisdiction: string;
  authority: string;
  case_number: string | null;
  case_url: string | null;
  filing_date: string | null;
  phase: string | null;
  phase_start_date: string | null;
  statutory_deadline: string | null;
  deadline_is_manual: boolean;
  status: string;
  decision_date: string | null;
  outcome: string;
  notes: string | null;
  phase_history: string | null;
  last_updated: string | null;
  target_ticker: string | null;
  target_company: string | null;
}

export interface RegulatoryFilingCreate {
  deal_id: number;
  authority: string;
  phase?: string | null;
  filing_date?: string | null;
  phase_start_date?: string | null;
  deadline_override?: string | null;
  case_number?: string | null;
  case_url?: string | null;
  decision_date?: string | null;
  notes?: string | null;
}

export interface RegulatoryFilingUpdate {
  phase?: string | null;
  phase_start_date?: string | null;
  deadline_override?: string | null;
  case_number?: string | null;
  case_url?: string | null;
  decision_date?: string | null;
  notes?: string | null;
}

export interface PhaseHistoryEntry {
  phase: string;
  start_date: string | null;
  end_date: string | null;
  deadline: string | null;
  outcome: string | null;
}

export interface PhasePreset {
  key: string;
  label: string;
  days: number | null;
  working_days: boolean;
  terminal: boolean;
}

export interface JurisdictionPreset {
  authority: string;
  jurisdiction: string;
  description: string;
  phases: PhasePreset[];
}

export interface DealAnalysis {
  id: number;
  deal_id: number;
  analysis_text: string | null;
  analysis_file_path: string | null;
  generated_date: string | null;
}

export interface CustomPrompt {
  id: number;
  prompt_key: string;
  prompt_name: string;
  prompt_text: string;
  last_updated: string | null;
}

export interface CustomPromptUpdate {
  prompt_name?: string;
  prompt_text?: string;
}

/** API error shape returned by the FastAPI backend */
export interface ApiError {
  detail: string;
}

/** Response from SEC filing fetch operation */
export interface SECFetchResponse {
  fetched: number;
  skipped: number;
  errors: string[];
  target_result: {
    fetched: number;
    skipped: number;
    errors: string[];
    label: string;
  } | null;
  acquirer_result: {
    fetched: number;
    skipped: number;
    errors: string[];
    label: string;
  } | null;
}

/** Response from CIK lookup */
export interface CIKLookupResponse {
  cik: string | null;
  ticker: string;
  message: string | null;
}
