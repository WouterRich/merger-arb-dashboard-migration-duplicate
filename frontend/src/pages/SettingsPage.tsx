import { useCallback, useState } from "react";
import { useApi } from "../hooks/useApi";
import { listPrompts, updatePrompt } from "../api/analysis";
import { ErrorAlert, LoadingSpinner } from "../components/common";
import type { CustomPrompt, CustomPromptUpdate } from "../types";

export default function SettingsPage() {
  const promptsFetcher = useCallback(() => listPrompts(), []);
  const { data: prompts, loading, error, refetch } =
    useApi<CustomPrompt[]>(promptsFetcher);

  const [editKey, setEditKey] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [saving, setSaving] = useState(false);

  function startEdit(prompt: CustomPrompt) {
    setEditKey(prompt.prompt_key);
    setEditText(prompt.prompt_text);
  }

  async function handleSave() {
    if (!editKey) return;
    setSaving(true);
    const payload: CustomPromptUpdate = { prompt_text: editText };
    await updatePrompt(editKey, payload);
    setSaving(false);
    setEditKey(null);
    refetch();
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Settings</h1>
      </div>

      {error && <ErrorAlert message={error} />}
      {loading && <LoadingSpinner />}

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Custom Prompts</h3>
        </div>

        {prompts && prompts.length === 0 && (
          <div className="text-muted" style={{ textAlign: "center", padding: 20 }}>
            No custom prompts configured yet.
          </div>
        )}

        {prompts?.map((p) => (
          <div
            key={p.id}
            style={{
              marginBottom: 16,
              padding: 14,
              background: "var(--bg-tertiary)",
              borderRadius: "var(--radius-md)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            <div className="flex-between" style={{ marginBottom: 8 }}>
              <div>
                <strong>{p.prompt_name}</strong>
                <span
                  className="text-mono text-muted"
                  style={{ marginLeft: 8, fontSize: "0.78rem" }}
                >
                  {p.prompt_key}
                </span>
              </div>
              {editKey !== p.prompt_key ? (
                <button className="btn btn-sm" onClick={() => startEdit(p)}>
                  Edit
                </button>
              ) : (
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    className="btn btn-sm"
                    onClick={() => setEditKey(null)}
                  >
                    Cancel
                  </button>
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={handleSave}
                    disabled={saving}
                  >
                    {saving ? "Saving…" : "Save"}
                  </button>
                </div>
              )}
            </div>
            {editKey === p.prompt_key ? (
              <textarea
                className="form-textarea"
                rows={8}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                style={{ width: "100%" }}
              />
            ) : (
              <pre
                style={{
                  fontSize: "0.78rem",
                  color: "var(--text-secondary)",
                  whiteSpace: "pre-wrap",
                  maxHeight: 160,
                  overflow: "auto",
                  margin: 0,
                  fontFamily: "var(--font-mono)",
                }}
              >
                {p.prompt_text}
              </pre>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
