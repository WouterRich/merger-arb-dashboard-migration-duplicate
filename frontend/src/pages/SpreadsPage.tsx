import { useCallback, useState } from "react";
import { useApi } from "../hooks/useApi";
import {
  getSpreadsOverview,
  upsertSpreadTerms,
  quickUpdateTerms,
  getSpreadTerms,
  submitPrices,
  getFundSettings,
  listFundRates,
  updateFundSettings,
  createFundRate,
  deleteFundRate,
} from "../api/spreads";
import { updateDeal } from "../api/deals";
import SpreadsTable from "../components/spreads/SpreadsTable";
import SpreadTermsForm from "../components/spreads/SpreadTermsForm";
import FundSettingsPanel from "../components/spreads/FundSettingsPanel";
import { ErrorAlert, LoadingSpinner } from "../components/common";
import type {
  DealUpdate,
  FundRate,
  FundSettings,
  SpreadTerms,
  SpreadTermsCreate,
  SpreadsOverview,
} from "../types";

export default function SpreadsPage() {
  const [tab, setTab] = useState<"overview" | "settings">("overview");
  const [editDealId, setEditDealId] = useState<number | null>(null);
  const [editTerms, setEditTerms] = useState<SpreadTerms | null>(null);

  const overviewFetcher = useCallback(() => getSpreadsOverview(), []);
  const settingsFetcher = useCallback(() => getFundSettings(), []);
  const ratesFetcher = useCallback(() => listFundRates(), []);

  const {
    data: overview,
    loading,
    error,
    refetch,
  } = useApi<SpreadsOverview>(overviewFetcher);

  const { data: fundSettings, refetch: refetchSettings } =
    useApi<FundSettings>(settingsFetcher);
  const { data: fundRates, refetch: refetchRates } =
    useApi<FundRate[]>(ratesFetcher);

  async function handleDealUpdate(dealId: number, patch: DealUpdate) {
    await updateDeal(dealId, patch);
    refetch();
  }

  async function handleQuickEdit(
    dealId: number,
    field: string,
    value: string | null,
  ) {
    await quickUpdateTerms(dealId, field, value);
    refetch();
  }

  async function handlePriceSubmit(
    dealId: number,
    targetPx: number | null,
    acquirerPx: number | null,
  ) {
    await submitPrices(dealId, {
      target_price: targetPx,
      acquirer_price: acquirerPx,
      source: "manual",
    });
    refetch();
  }

  async function openTermsEdit(dealId: number) {
    try {
      const terms = await getSpreadTerms(dealId);
      setEditTerms(terms);
    } catch {
      setEditTerms(null);
    }
    setEditDealId(dealId);
  }

  async function handleSaveTerms(data: SpreadTermsCreate) {
    if (editDealId == null) return;
    await upsertSpreadTerms(editDealId, data);
    setEditDealId(null);
    setEditTerms(null);
    refetch();
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Spreads</h1>
        <div className="tabs" style={{ margin: 0, border: "none" }}>
          <button
            className={`tab ${tab === "overview" ? "active" : ""}`}
            onClick={() => setTab("overview")}
          >
            Overview
          </button>
          <button
            className={`tab ${tab === "settings" ? "active" : ""}`}
            onClick={() => setTab("settings")}
          >
            Fund Settings
          </button>
        </div>
      </div>

      {error && <ErrorAlert message={error} />}

      {tab === "overview" && (
        <>
          {loading && !overview && <LoadingSpinner />}
          {overview && (
            <>
              <div className="card">
                <SpreadsTable
                  spreads={overview.spreads ?? []}
                  totals={overview.totals ?? { gain_eur: 0, risk_eur: 0, count: 0, avg_ann_net: null, avg_ann_gross: null, avg_impl_prob: null }}
                  onQuickEdit={handleQuickEdit}
                  onPriceSubmit={handlePriceSubmit}
                  onEditTerms={openTermsEdit}
                  onDealUpdate={handleDealUpdate}
                />
              </div>

              {(overview.deals_without_terms?.length ?? 0) > 0 && (
                <div className="card" style={{ marginTop: 16 }}>
                  <div className="card-header">
                    <h3 className="card-title">
                      Deals Without Spread Terms
                    </h3>
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 8,
                    }}
                  >
                    {(overview.deals_without_terms ?? []).map((d) => (
                      <button
                        key={d.id}
                        className="btn btn-sm"
                        onClick={() => openTermsEdit(d.id)}
                      >
                        + {d.target_ticker || d.target_company}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {tab === "settings" && (
        <>
          {fundSettings && fundRates && (
            <FundSettingsPanel
              settings={fundSettings}
              rates={fundRates}
              onUpdateSettings={async (data) => {
                await updateFundSettings(data);
                refetchSettings();
                refetch();
              }}
              onCreateRate={async (data) => {
                await createFundRate(data);
                refetchRates();
                refetch();
              }}
              onDeleteRate={async (rateId) => {
                await deleteFundRate(rateId);
                refetchRates();
                refetch();
              }}
            />
          )}
        </>
      )}

      {editDealId != null && (
        <SpreadTermsForm
          dealId={editDealId}
          existing={editTerms}
          onSubmit={handleSaveTerms}
          onClose={() => {
            setEditDealId(null);
            setEditTerms(null);
          }}
        />
      )}
    </div>
  );
}
