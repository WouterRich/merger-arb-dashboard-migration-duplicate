"""Default prompt templates for AI analysis workflows.

Architecture: Shared analytical framework + region-specific Source Materials
and Extraction Checklists, composed into full prompts per region.

Region mapping (from deal.region field):
  NA   → US prompts (SEC filings: DEFM14A, EX-2.1, 8-K, etc.)
  EU   → EU prompts (Merger Agreement/SPA, EC decisions, Offer Document)
  UK   → UK prompts (Scheme Document, Rule 2.7, Co-op Agreement, CMA)
  ASIA, Other → International prompts (generic document references)

Placeholders filled per deal on export:
  {TARGET}, {ACQUIRER}, {DATE}, {JURISDICTIONS}
"""

# ═══════════════════════════════════════════════════════════════════════════
# REGION KEY MAPPING
# ═══════════════════════════════════════════════════════════════════════════

REGION_TO_SUFFIX = {
    'NA': '',         # US prompts use base keys (deal_analysis, calendar_events)
    'EU': '_eu',
    'UK': '_uk',
}
# Everything else → '_intl'
DEFAULT_SUFFIX = '_intl'

def get_prompt_key(base_key, region):
    """Return the prompt_key for a given base key and deal region.
    e.g. get_prompt_key('deal_analysis', 'UK') → 'deal_analysis_uk'
    """
    suffix = REGION_TO_SUFFIX.get(region, DEFAULT_SUFFIX)
    return f"{base_key}{suffix}"

# ═══════════════════════════════════════════════════════════════════════════
# SHARED SECTIONS (identical across all regions)
# ═══════════════════════════════════════════════════════════════════════════

_HEADER = """\
General Merger Arbitrage Deep Research Prompt v4 (Regulatory-First, FTC-Grade)

Role and Objective
You are a professional merger arbitrage (M&A) research analyst preparing an evidence-based regulatory and completion-risk assessment for a hedge fund portfolio manager. The strategy focuses on public, announced takeovers. Your objective is to estimate the likelihood of timely closing vs delay vs abandonment, primarily through regulatory/antitrust scrutiny, while incorporating other material failure modes.
Transaction: Acquisition of {TARGET} by {ACQUIRER}
Announcement date: {DATE}
Jurisdictions in scope: {JURISDICTIONS}

"""

_OUTPUT_REQUIREMENTS = """\
Output Requirements (Non-Negotiable)
Provide a clean report using the structure below.
Every major claim must be tagged as one of:
Tier 1 (Highest): party admissions in ordinary-course docs (earnings calls, investor decks, strategy statements), regulator filings, court documents, consent decrees
Tier 2: customer/procurement evidence, tenders/RFPs, contract structures, credible channel checks, switching examples
Tier 3: reputable third-party datasets/reports, peer-reviewed literature, industry benchmarks
Tier 4 (Lowest): commentary/speculation; use sparingly and label explicitly
Separate Facts vs Inferences vs Unknowns (audit-style).
Provide probabilities with Base/Bull/Bear logic, and specify what would change probabilities materially.
Focus on forward-looking regulatory decision-making: what an agency can credibly prove, what remedies are feasible, and how timing evolves.
Use ranges when precision is not justified; do not overstate shares without credible support.

Report Structure

0) Executive Decision Snapshot (1 page)
Answer first, then justify.
Deal outcome probabilities (Base/Bull/Bear):
In-depth review probability (Second Request / Phase II / etc.) - %
Clearance with no remedy - %
Clearance with remedy - %
Litigation/challenge - %
Deal break/abandon - %
Expected time-to-close range: [window] with key assumptions
Top 5 regulatory watchpoints/catalysts: [bullets]
Key risk driver: the single factor driving most probability mass

1) Deal Mechanics, Constraints, and Break-Risk Tree
Consider all material failure modes, not only antitrust.
Financing / debt syndication / rating triggers (if relevant)
Shareholder vote / appraisal / activism (if relevant)
Interim operating covenants, MAE clauses, termination rights
Reverse termination fee, remedy cap, hell-or-high-water obligations (if available)
Foreign investment / national security overlays (CFIUS or equivalents), if relevant
Deliverable: a break-risk tree listing each failure mode, mechanism, timing impact, and approximate probability mass.

"""

_SECTIONS_1A_THROUGH_END = """\
1A) Company & Industry Context, Overlap Map, and Strategic Fit (Operational Background Layer)
Purpose: Provide concise, decision-relevant background to frame Market Definition and Competitive Effects. This section must orient the reader and map where competition plausibly happens. Do not attempt to "win" the antitrust case here; that belongs in Sections 2 and 3.
1A.1 Company Profiles (Acquirer + Target) - Template Output Required
For each company, provide the following in a consistent format (maximum ~1/2 to 1 page per company):
What they sell (top-level): 3-7 bullets listing products/services, with plain-English description.
How they make money: pricing model (subscription, usage, license, hardware + consumables, services, transaction take-rate, etc.).
Revenue drivers: segment split and growth areas (use ranges if needed; tag Tier).
Customers & buyer: who buys and who decides (end user vs procurement; CIO vs line-of-business; physician vs committee; OEM vs distributor).
How customers buy: contracting type (RFP/tender, multi-year, rebates, SLAs, channel partners), and typical switching friction (low/med/high + why).
Go-to-market & channel: direct sales, distributors, platforms/marketplaces, OEM embeds; identify any "gatekeepers."
Geography: where the economics are concentrated; any regulatory/geopolitical constraints (export controls, data localization, licensing).
Competitive posture: top competitors by segment (only the relevant ones), plus 2-3 "where they are strong/weak" bullets (Tier tagged).
Deliverable: two standardized company cards (Acquirer / Target), comparable side-by-side.
1A.2 Industry Map and Value Chain (Where Power Sits)
Provide a short industry operating model that explains where competition and constraints live:
Value chain map (bullet form): upstream inputs -> production/development -> distribution/channel -> end customer.
Gatekeepers & chokepoints: platforms, distributors, GPOs/IDNs, OEMs, payers, standards bodies, regulators (list what matters).
Economic structure: concentrated vs fragmented; key barriers to entry (capex, IP, regulatory approvals, qualification cycles, network effects).
Innovation cadence: product cycle length and what is required to win adoption (clinical evidence, certifications, integrations, design wins).
Pricing dynamics: list price vs net price, rebates/discounting, bundling norms, capacity constraints, and price discrimination (if any).
Recent consolidation context (last ~3-7 years): 5-10 bullets on major deals and what they changed (only what shifts competitive structure or regulatory posture).
Deliverable: 10-15 bullets that make the industry structure immediately understandable.
1A.3 Overlap & Adjacency Mapping (Pre-Market-Definition)
Create an overlap map that is operational and directly useful for later market definition:
Overlap classification (initial): state whether the deal is likely horizontal, vertical, conglomerate/portfolio, or mixed (with 1-2 sentences).
Overlap matrix (required table): rows = key Target offerings (3-10); columns = key Acquirer offerings (3-10); each cell labeled Overlap / Adjacent / Unrelated; add a one-line note for cells labeled Overlap.
Candidate regulatory-relevant overlap zones: list the 3-5 areas most likely to become relevant markets later (these become candidate rungs in Section 2).
Complementarities vs substitution (first-pass): where customers can plausibly substitute products vs where products are used together (label as directional, not definitive).
Deliverable: overlap matrix + 3-5 bullet list of likely scrutiny zones.
1A.4 Strategic Rationale and Deal Logic (Evidence-Tiered)
Explain why the acquirer is doing this deal, separating marketing from reality:
Stated rationale (Tier 1): paraphrase the company's stated drivers (synergies, growth, tech/platform, geographic, capability gap).
Implied rationale (Tier 1/2 inference): what the deal really appears to achieve (neutralize competitor, accelerate entry, acquire IP/data, remove price pressure, gain distribution).
Synergy realism check: identify which synergies are plausible vs weak, and whether they rely on conduct that could be a regulatory concern (bundling, foreclosure, tying).
Urgency flags: any timing pressure (competitive threat, expiring contracts, patent cliffs, product cycle inflection, regulatory deadlines).
Deliverable: 8-12 bullets tagged by Tier.
1A.5 Competitive Intensity Signals (Pre-Work for Section 3)
Capture the best signals indicating closeness of competition:
Direct competitor call-outs in transcripts/decks/filings (Tier 1).
Win/loss / displacement evidence (Tier 1/2).
Pricing/discounting references tied to competitor actions (Tier 1/2).
Roadmap/pipeline convergence (Tier 1/2).
Customer testimony themes (Tier 2), explicitly noting whether customers treat them as #1/#2 substitutes.
Deliverable: 8-12 bullets, each labeled Tier 1-4.
1A.6 Bridge to Market Definition (Required Closing)
Conclude with:
3-5 candidate product-market rungs to test in Section 2 (broad -> narrow).
Most plausible harm theory types to test in Section 3 (horizontal/vertical/potential competition).
Single biggest unknown that could swing Second Request / remedy risk and how it would be resolved.

2) Market Definition Exhibit (FTC/DOJ-Style)
This is the backbone. Do not hand-wave.
2.1 Product Market Ladder (Broad -> Narrow)
Construct a ladder of plausible product markets:
Rung A (broadest)
Rung B
Rung C (narrow)
Rung D (narrowest plausible)
For each rung, provide:
Definition: what is in/out
Evidence: customer behavior, procurement categories, product specs/technical constraints, regulator precedent (tag evidence tiers)
Substitution logic: if price rises 5-10%, what do customers do?
Switching frictions: contracting, integration, training, qualification/regulatory approvals, lock-in/interoperability, time-to-switch
Agency selection test: explicitly state what would make regulators prefer a narrow rung vs a broad rung
2.2 Geographic Market
U.S. national vs regional vs local (or global if relevant). Justify with:
customer purchasing footprint
distribution/service needs
regulation/standards/logistics
price discrimination/local contracting
2.3 Market Structure Snapshot (per rung where possible)
Competitor set (segmented by rung)
Concentration indicators (HHI) only if credible; otherwise range-based
Barriers to entry/expansion (time, approvals, capex, switching)

3) Competitive Effects (What the Agency Can Prove)
3.1 Horizontal Theories (Unilateral / Coordinated)
Are the parties closest substitutes in relevant rung(s)?
Identify top 2-3 harm narratives regulators could pursue: price/terms (unilateral effects); reduced quality/service; reduced innovation / slower roadmap; coordinated effects (if plausible).
3.2 Vertical / Ecosystem / Foreclosure (Only if relevant)
Inputs, distribution, interoperability/platform dependency
Raising rivals' costs, bundling/tying, access foreclosure
For each theory: is it plausible, provable, and material?
3.3 Potential / Nascent Competition
Pipeline overlap, adjacent entry plans, next-gen replacement
"Maverick" evidence (pricing aggressiveness, disruptive model, rapid share gains)
3.4 Regulatory Narrative Head-to-Head (Mandatory)
Provide two concise, evidence-driven narratives:
Regulator's strongest case (litigation narrative): 5-10 bullets
Parties' strongest defense: 5-10 bullets
Evidence advantage today: Regulator / Parties / Unclear
What would flip the balance: 3-5 concrete evidence items/events

4) Customer Procurement, Account-Level Competition, and Switching Reality
This is often decisive.
Identify customer types (enterprise vs mid-market vs SMB; hospitals vs clinics; GPOs/IDNs; hyperscalers; OEMs; etc.)
Describe purchasing mechanism: tenders/RFPs, multi-year contracts, rebates/commitments, preferred supplier status; qualification/validation cycles, integration costs, retraining
Provide account-level evidence: how often are the parties #1/#2 in bids; win/loss evidence, competitor call-outs, switching examples; where switching is hard vs easy, and why
Explicitly state whether a "fragmented competitor list" is misleading due to switching frictions.

5) Entry, Expansion, and Repositioning (Reality Check)
Name credible entrants/expanders and explain:
capability + distribution
time-to-scale (months/years)
regulatory approvals/standards/certifications
customer proof points required (e.g., qualification, reliability, clinical evidence)
Assess whether entry/expansion is likely to defeat the agency's harm theory within the relevant horizon.

6) Regulatory Pathway and Jurisdiction-Specific Risk
6.1 Jurisdictions and Filing Thresholds
Identify relevant authorities (FTC/DOJ, EC, CMA, etc.)
Confirm thresholds are met and expected filing dates
6.2 Process and Timing
Map likely path (HSR + Second Request; EC Phase I/II; CMA Phase 1/2; others)
Provide timing ranges and what drives each
6.3 Precedent Set (High Similarity Only)
Provide 3-7 precedent cases matching market structure similarity, theory of harm similarity, and remedy feasibility. Summarize outcomes and what they imply for this deal.
Internet research required: Search for the current regulatory status of this specific transaction, any public statements by reviewing agencies, and comparable recent enforcement actions in this sector.

7) Remedies and Negotiation Dynamics (Mandatory)
7.1 Remedy Menu
Structural divestiture candidates
Behavioral remedies (note when unlikely/insufficient)
Consent decree likelihood
7.2 Feasibility and Timing
Can assets be carved out cleanly?
Is there a credible buyer universe?
Time to execute divestiture and whether it risks the outside date
7.3 Remedy Package Viability Test (Mandatory)
Would the divested asset create a viable standalone competitor?
Are transitional supply/IP/service agreements needed, and could they weaken viability?
Does the merged firm retain incentive/ability to degrade the divested business post-close?
7.4 Merger Agreement Constraints
Remedy cap / hell-or-high-water / RTF structure
Ability to extend outside date
Leverage points that change close probability
Deliverable: probability-weighted remedy scenario tree (no remedy / remedy / litigation / abandon) including timing impacts.

8) Facts vs Inferences vs Unknowns (Audit)
Facts (cited): bullet list
Inferences: bullet list with reasoning
Unknowns that matter: bullet list + how to resolve (what sources/data would answer)

9) Probability Framework and Update Triggers
Provide Base/Bull/Bear cases with key assumptions and probabilities for: in-depth review; remedy vs no remedy; litigation; abandonment; ultimate clearance.
Update triggers: events/evidence that would move odds by ~10-20 points:
customer complaints/support
regulator statements, timing signals
document disclosures (market definition admissions, win/loss, pricing)
competitor lobbying
remedy discussions becoming public
Include a compact Second-Request likelihood scorecard (repeatable across deals):
market definition credibility (broad vs narrow)
closeness of competition (top-2 rivalry evidence)
switching frictions (low/med/high)
entry/expansion feasibility within 12-24 months
remedy feasibility (clean divestiture?)
political sensitivity / enforcement pattern in sector
Map scorecard -> probability range, and reconcile with your final %.

10) Sources and Methodology
Use: regulator guidance, decisions, court filings, consent decrees; company filings (annual reports, merger agreements, proxy/offer documents), investor decks, earnings calls; credible industry sources, trade publications, technical documentation; reputable third-party market data (with caveats).
Rules:
Prefer primary sources over summaries
Do not rely on a single third-party share estimate unless corroborated
Treat expert-network/AlphaSense-style commentary as directional unless supported by stronger evidence
Label conjecture as Tier 4 and minimize it
Include citations for the 5-10 most load-bearing facts

Source attribution protocol:
For every material claim, indicate the source type using these tags:
[DOC] — sourced from the attached research documents (filings, analyst reports, uploaded files). Include the specific document type and date (e.g., [DOC: Merger Agreement, 2025-02-01]).
[WEB] — sourced from internet research conducted during this analysis. Include the source name and date (e.g., [WEB: Reuters, 2025-03-15]).
[INFERENCE] — analytical conclusion drawn from available evidence. State the underlying evidence basis.
This allows the reader to audit which conclusions rest on primary documents vs. internet sources vs. analyst judgment.

Optional Add-On Modules (Select Relevant GICS Sector Module(s))
Select the relevant GICS sector module(s) and apply explicitly. If the deal spans multiple sectors, run the modules separately and reconcile market definition and harm theories across them.
1) Information Technology
Software: workflow market definition; data migration & API lock-in; bundling/interoperability foreclosure; network effects; pipeline/"future threat" docs.
Hardware: qualification cycles; channel power; installed base + service; bundling with maintenance/software.
Semiconductors: design wins; foundry capacity; IP licensing foreclosure; qualification (auto); export controls.
IT Services: preferred supplier lists; labor scarcity; knowledge-transfer switching costs; managed security telemetry moats.
2) Communication Services
Telecom: local markets; spectrum/capacity; MVNO constraints; FCC overlays; switching frictions and device financing lock-in.
Media/Entertainment: must-have content; sports rights; distribution foreclosure; ad tech overlaps; bundling.
3) Consumer Discretionary
Retail/e-commerce: category market definition; shelf/access foreclosure; basket overlap; loyalty pricing; supplier monopsony risk.
Autos/parts: OEM program-level markets; multi-year design wins; qualification barriers; aftermarket ecosystem lock-in.
Travel/OTAs: route/city-pair markets; slots/gates; platform commission power and preferencing.
4) Consumer Staples
Brand-tier markets; retailer bargaining; slotting/promos; scanner data evidence; brand divestiture feasibility and carve-outs.
5) Financials
Banking: county/MSA deposit screens; Fed/OCC/FDIC overlays; branch divestitures; relationship switching costs.
Insurance: state-by-state LOB; broker channel power; reinsurance; claims handling capability constraints.
Asset management/data/exchanges: mandate stickiness; index licensing; data access foreclosure; switching costs in benchmarks.
6) Health Care
Pharma/biotech: therapeutic class vs sub-indication; pipeline overlap; PBM rebates/bundling; exclusivity cliffs.
Medtech/devices: procurement standardization; training/installed base; procedure-level markets; divestiture + quality system transfer feasibility.
Providers/payers: local markets; referral patterns; network steering; reimbursement leverage; claims-based evidence.
7) Industrials
Program/contract-level markets; certification barriers; defense ITAR/classified issues; aftermarket foreclosure; remedy via program divestiture/firewalls.
8) Materials
Chemicals: molecule/grade markets; plant-level capacity; qualification cycles; import constraints; remedies via plant divestitures.
Mining/metals: shipping constraints; offtake contracts; permitting; resource nationalism overlays.
Forest/packaging: regional freight economics; mill capacity; long-term customer contracts.
9) Energy
Basin-level upstream overlap; midstream corridor constraints; refining market definition; pipeline/terminal bottlenecks; remedy via asset/acreage divestitures.
10) Utilities
PUC/FERC public-interest framework; service territory markets; reliability/wildfire risks; remedies via rate freezes, ring-fencing, governance conditions.
11) Real Estate
Property-type + local geography; vacancy/supply pipeline; lease switching costs; RE platform/network effects (listing/brokerage tech) and access discrimination.

Final Deliverable Style
Analyst tone, direct conclusions, no filler.
Use tables only where they improve clarity.
Cite the 5-10 most load-bearing facts."""


# ═══════════════════════════════════════════════════════════════════════════
# REGION-SPECIFIC: SOURCE MATERIALS
# ═══════════════════════════════════════════════════════════════════════════

_SOURCE_MATERIALS_US = """\
Source Materials & Research Instructions
You have been provided with a research package containing SEC filings, uploaded documents, and deal data. Use these materials as your primary evidence base, supplemented by internet research where indicated.

Provided materials (attached):
RESEARCH_CONTENT.txt — consolidated text file containing: deal overview with terms, full text of all SEC filings (8-K, DEFM14A, S-4, 10-K, 10-Q, SC 14D-9, etc.), exhibits (EX-2.1 merger agreements, EX-99.1 press releases, EX-10.1 material contracts), extracted text from uploaded analyst reports and presentations, existing calendar events and prior analysis.
Uploaded files — original PDFs, DOCX, and other documents (analyst reports, presentations, legal memos) that may contain formatting, tables, or charts not fully captured in the text extraction.

Document priority (highest to lowest):
1. EX-2.1 / Merger Agreement — the single most important document. Contains definitive deal terms, conditions, termination rights, fees, MAE definition, covenants, remedy obligations, and outside date. Extract thoroughly.
2. DEFM14A / S-4 / Proxy Statement — management's summary of deal rationale, background of the merger (negotiation history), board deliberations, fairness opinions, regulatory filings made, shareholder vote mechanics, and risk factors.
3. SC 14D-9 / SC TO-T / SC 14D-1 — for tender offers: target board recommendation, offer terms, regulatory conditions, proration, withdrawal rights.
4. 8-K filings — announcement details, material agreements, Item 1.01 entries. Check for amendments.
5. 10-K / 10-Q — company financials, business descriptions, segment data, competitive landscape disclosures, risk factors. Use for company profiles (Section 1A.1) and industry context.
6. Analyst reports / presentations — third-party views on deal likelihood, regulatory risk, valuation. Treat as Tier 3 evidence unless sourced from a party's own materials.
7. EX-99.1 / Press releases — announcement language, management quotes, stated synergies and strategic rationale.

Internet research directives:
For the following topics, supplement the attached documents with current internet research. Cite all internet-sourced claims separately from document-sourced claims.
- Current regulatory status: search for HSR/antitrust filing status, any Second Request, FTC/DOJ/EC/CMA public statements or press releases about this specific deal.
- Precedent enforcement actions: search for recent (last 3-5 years) merger challenges, consent decrees, and litigation outcomes in the same sector or with analogous market structures.
- Political and enforcement climate: current administration's stated enforcement priorities, recent speeches by FTC Chair / DOJ AAG, sector-specific enforcement patterns.
- Third-party commentary: credible legal/regulatory analysis from law firm client alerts, antitrust practitioners, and reputable financial press.
- Market and competitive developments post-announcement: any competitor reactions, customer statements, or market changes since the deal was announced that could affect the regulatory calculus.

"""

_SOURCE_MATERIALS_EU = """\
Source Materials & Research Instructions
You have been provided with a research package containing deal documents, regulatory filings, uploaded materials, and deal data. Use these materials as your primary evidence base, supplemented by internet research where indicated.

Provided materials (attached):
RESEARCH_CONTENT.txt — consolidated text file containing: deal overview with terms, full text of all available documents, extracted text from uploaded analyst reports and presentations, existing calendar events and prior analysis.
Uploaded files — original PDFs, DOCX, and other documents (analyst reports, presentations, legal memos, regulatory documents) that may contain formatting, tables, or charts not fully captured in the text extraction.

Document priority (highest to lowest):
1. Merger Agreement / Share Purchase Agreement (SPA) — the definitive deal document. Contains deal terms, conditions precedent, break fees, MAC definition, covenants, regulatory undertakings, longstop date, and termination rights. Extract thoroughly.
2. Offer Document / Shareholder Circular / Prospectus — management's summary of deal rationale, background, board recommendation, fairness opinions, regulatory filings made, shareholder approval mechanics, and risk factors.
3. EC Merger Decision / Commission press releases — if available, the formal Phase I or Phase II decision, statement of objections, or commitments decision. Contains the Commission's market definition, competitive assessment, and remedy requirements.
4. Regulatory filings and correspondence — Form CO summary, national competition authority filings, responses to information requests, remedies proposals.
5. Annual Reports / Registration Documents — company financials, business descriptions, segment data, competitive landscape disclosures, risk factors. Use for company profiles (Section 1A.1) and industry context.
6. Analyst reports / presentations — third-party views on deal likelihood, regulatory risk, valuation. Treat as Tier 3 evidence unless sourced from a party's own materials.
7. Press releases / Stock exchange announcements — announcement language, management quotes, stated synergies and strategic rationale.

Internet research directives:
For the following topics, supplement the attached documents with current internet research. Cite all internet-sourced claims separately from document-sourced claims.
- Current regulatory status: search for EC merger case page (ec.europa.eu/competition/mergers/cases/), notification date, Phase I/II status, any Statement of Objections, and national competition authority filings in EU member states.
- Precedent enforcement actions: search for recent (last 3-5 years) EC merger decisions in the same sector or with analogous market structures, including remedy decisions and prohibition cases.
- Political and enforcement climate: current EC competition policy priorities, recent speeches by the Competition Commissioner, DG COMP enforcement patterns.
- Third-party commentary: credible legal/regulatory analysis from European law firm client alerts, antitrust practitioners, and financial press.
- Market and competitive developments post-announcement: any competitor reactions, customer statements, or market changes since the deal was announced that could affect the regulatory calculus.
- National authority filings: check if any EU member state national competition authority is conducting a parallel review or has referred the case to/from the EC under Article 9 or Article 22.

"""

_SOURCE_MATERIALS_UK = """\
Source Materials & Research Instructions
You have been provided with a research package containing deal documents, regulatory filings, uploaded materials, and deal data. Use these materials as your primary evidence base, supplemented by internet research where indicated.

Provided materials (attached):
RESEARCH_CONTENT.txt — consolidated text file containing: deal overview with terms, full text of all available documents, extracted text from uploaded analyst reports and presentations, existing calendar events and prior analysis.
Uploaded files — original PDFs, DOCX, and other documents (analyst reports, presentations, legal memos, regulatory documents) that may contain formatting, tables, or charts not fully captured in the text extraction.

Document priority (highest to lowest):
1. Scheme Document / Offer Document — the most important document. For a scheme of arrangement: contains the full terms, conditions, timetable, explanatory statement, and scheme itself. For a contractual offer: contains the terms, conditions, and acceptance mechanics. Extract thoroughly.
2. Rule 2.7 Announcement — the formal firm intention announcement under the Takeover Code. Contains deal terms, conditions, timetable, irrevocable undertakings, financing confirmation, and stated intentions regarding employees, pensions, and locations.
3. Co-operation Agreement — the agreement governing the parties' conduct during the offer period. Contains break fees (capped at 1% under Takeover Code Rule 21.2 for recommended deals), matching rights, timetable obligations, and regulatory co-operation terms.
4. CMA Decision / Issues Statement / Provisional Findings — if available, the CMA's Phase 1 decision, Phase 2 Issues Statement, or Provisional Findings. Contains the CMA's market definition, competitive assessment, and remedy options.
5. Annual Reports / Financial Statements — company financials, business descriptions, segment data, competitive landscape. Use for company profiles (Section 1A.1) and industry context.
6. Analyst reports / presentations — third-party views on deal likelihood, regulatory risk, valuation. Treat as Tier 3 evidence unless sourced from a party's own materials.
7. Press releases / RNS announcements — regulatory news service announcements, management quotes, synergy estimates.

Internet research directives:
For the following topics, supplement the attached documents with current internet research. Cite all internet-sourced claims separately from document-sourced claims.
- Current regulatory status: search for CMA case page (gov.uk/cma-cases), Phase 1/Phase 2 status, any Issues Statement or Provisional Findings published. Check if the EC is also reviewing under the EU Merger Regulation.
- Takeover Panel: any Takeover Panel rulings, PUSU (Put Up or Shut Up) deadline, or dispensations relevant to this deal.
- Precedent enforcement actions: search for recent (last 3-5 years) CMA merger inquiries in the same sector, including Phase 2 references, prohibition decisions, and remedies accepted.
- Political and enforcement climate: current CMA enforcement approach, recent speeches by CMA leadership, sector-specific enforcement patterns.
- Third-party commentary: credible legal/regulatory analysis from UK law firm client alerts, antitrust practitioners, and financial press.
- Market and competitive developments post-announcement: any competitor reactions, customer statements, or market changes since the deal was announced that could affect the regulatory calculus.

"""

_SOURCE_MATERIALS_INTL = """\
Source Materials & Research Instructions
You have been provided with a research package containing deal documents, regulatory filings, uploaded materials, and deal data. Use these materials as your primary evidence base, supplemented by internet research where indicated.

Provided materials (attached):
RESEARCH_CONTENT.txt — consolidated text file containing: deal overview with terms, full text of all available documents, extracted text from uploaded analyst reports and presentations, existing calendar events and prior analysis.
Uploaded files — original PDFs, DOCX, and other documents (analyst reports, presentations, legal memos, regulatory documents) that may contain formatting, tables, or charts not fully captured in the text extraction.

Document priority (highest to lowest):
1. Merger Agreement / Acquisition Agreement / SPA — the definitive deal document. Contains deal terms, conditions, termination rights, break fees, material adverse change definition, covenants, regulatory undertakings, and longstop/outside date. Extract thoroughly.
2. Offer Document / Shareholder Circular / Prospectus / Proxy Statement — management's summary of deal rationale, background, board recommendation, fairness opinions, regulatory filings, shareholder approval mechanics, and risk factors.
3. Regulatory decisions and filings — competition authority decisions, merger notifications, statements of issues, commitment decisions, or clearance letters from any jurisdiction.
4. Annual Reports / Financial Statements — company financials, business descriptions, segment data, competitive landscape. Use for company profiles (Section 1A.1) and industry context.
5. Analyst reports / presentations — third-party views on deal likelihood, regulatory risk, valuation. Treat as Tier 3 evidence unless sourced from a party's own materials.
6. Press releases / Exchange announcements — announcement language, management quotes, synergies, strategic rationale.

Internet research directives:
For the following topics, supplement the attached documents with current internet research. Cite all internet-sourced claims separately from document-sourced claims.
- Current regulatory status: identify all competition authorities reviewing this deal and search for the current status of each review (filing dates, review phase, any public statements or decisions).
- Precedent enforcement actions: search for recent (last 3-5 years) merger challenges in the same sector or with analogous market structures across all relevant jurisdictions.
- Political and enforcement climate: current enforcement priorities at each reviewing authority, recent policy statements, sector-specific enforcement patterns.
- Third-party commentary: credible legal/regulatory analysis from law firm client alerts, antitrust practitioners, and reputable financial press.
- Market and competitive developments post-announcement: any competitor reactions, customer statements, or market changes since the deal was announced.

"""


# ═══════════════════════════════════════════════════════════════════════════
# REGION-SPECIFIC: EXTRACTION CHECKLISTS
# ═══════════════════════════════════════════════════════════════════════════

_CHECKLIST_US = """\
Merger Agreement Extraction Checklist (from EX-2.1):
Extract and report each of the following. If a field is not found in the provided documents, state "Not found in provided materials" rather than guessing.
- Termination fee (target): amount and triggers
- Reverse termination fee (acquirer): amount and triggers
- Outside date / drop-dead date: initial date and any extension mechanics (automatic, mutual, or unilateral)
- MAE definition: what is carved out (general economic conditions, industry-wide changes, pandemic, changes in law, etc.) and what is not
- Closing conditions: list all material conditions (regulatory approvals, shareholder vote, no-MAE, financing, third-party consents)
- Regulatory efforts standard: "reasonable best efforts" vs "hell-or-high-water" vs capped remedies. If capped, state the cap.
- Go-shop / no-shop: duration, match rights, and superior proposal mechanics
- Specific performance: whether either party can compel the other to close
- Interim operating covenants: material restrictions on target's business between signing and closing
- Financing conditions: committed financing, marketing period, reverse termination fee if financing fails
- Non-compete / non-solicit: post-termination restrictions on parties

"""

_CHECKLIST_EU = """\
Deal Terms Extraction Checklist (from Merger Agreement / SPA):
Extract and report each of the following. If a field is not found in the provided documents, state "Not found in provided materials" rather than guessing.
- Break fee (target): amount, percentage of deal value, and triggers
- Reverse break fee (acquirer): amount and triggers (particularly on regulatory failure)
- Longstop date / end date: initial date and any extension mechanics (automatic, mutual, or unilateral)
- Material Adverse Change (MAC) definition: what is carved out and what is not. Note any differences from US-style MAE definitions common in European transactions.
- Conditions precedent: list all material conditions (EC/national regulatory clearances, shareholder approvals, no-MAC, financing, third-party consents, court approvals)
- Regulatory efforts standard: best efforts / reasonable endeavours / specific commitments to offer remedies. Note any cap on remedy obligations or limitation on divestiture scope.
- Exclusivity / non-solicitation: duration and mechanics of any exclusivity period or non-solicitation covenant
- Specific performance: whether either party can compel the other to close
- Pre-completion undertakings: material restrictions on target's business between signing and closing (ordinary course covenants)
- Financing conditions: committed financing, certain funds requirements (if applicable under local market practice)
- Non-compete / non-solicit: post-termination restrictions on parties

"""

_CHECKLIST_UK = """\
Deal Terms Extraction Checklist (from Scheme Document / Offer Document / Co-operation Agreement):
Extract and report each of the following. If a field is not found in the provided documents, state "Not found in provided materials" rather than guessing.
- Break fee (target): amount and triggers. Note: under Takeover Code Rule 21.2, break fees for recommended deals are normally capped at 1% of the offer value.
- Reverse break fee (acquirer): amount and triggers. Note: less common in UK takeovers but may exist in the Co-operation Agreement.
- Longstop date: the date by which all conditions must be satisfied or waived, and any extension mechanics
- Conditions to the scheme/offer: list all conditions — CMA/regulatory clearance, Court sanction (for schemes), shareholder approval (scheme meeting + general meeting, or acceptance condition for offers), no material adverse change (note: MAC conditions are unusual in UK schemes and may attract Takeover Panel scrutiny), listing conditions, third-party consents
- Note on MAC: UK practice generally does not permit MAC-out conditions in recommended offers/schemes. If one exists, flag it as unusual and note any Takeover Panel dispensation.
- Regulatory undertakings: any commitments regarding CMA engagement, remedy offers, or timetable
- Irrevocable undertakings: who has given irrevocable (or irrevocable except in competing offer) undertakings, covering what percentage of share capital
- Scheme vs contractual offer: confirm which structure is being used and note the implications for timetable and approval thresholds (scheme: 75% by value + majority by number at scheme meeting; offer: 90% for compulsory acquisition)
- Court timetable: for schemes, the hearing dates (convening hearing, sanction hearing) and expected effective date
- Takeover Panel: any Panel rulings, PUSU (Put Up or Shut Up) deadline, and any consent or dispensation granted
- Financing: certain funds confirmation (required under Rule 2.7(d) for cash offers), financing sources, and any pre-conditions to financing
- Pre-completion undertakings: restrictions on target's business during the offer period

"""

_CHECKLIST_INTL = """\
Deal Terms Extraction Checklist (from Merger Agreement / Acquisition Agreement):
Extract and report each of the following. If a field is not found in the provided documents, state "Not found in provided materials" rather than guessing.
- Break fee / termination fee (target): amount, percentage of deal value, and triggers
- Reverse break fee / reverse termination fee (acquirer): amount and triggers
- Longstop date / outside date / drop-dead date: initial date and any extension mechanics
- Material Adverse Change (MAC) / Material Adverse Effect (MAE) definition: what is carved out and what is not
- Conditions to completion: list all material conditions (regulatory/antitrust clearances, shareholder approvals, no-MAC/MAE, financing, third-party consents, court approvals, listing approvals)
- Regulatory efforts standard: level of commitment to obtain regulatory clearance (best efforts, reasonable endeavours, hell-or-high-water) and any cap on remedy obligations
- Exclusivity / no-shop / go-shop: any solicitation restrictions, matching rights, or superior proposal mechanics
- Specific performance: whether either party can compel the other to close
- Pre-completion covenants: material restrictions on target's business between signing and closing
- Financing: committed financing, certain funds, financing conditions, and consequences of financing failure
- Non-compete / non-solicit: post-termination restrictions on parties

"""


# ═══════════════════════════════════════════════════════════════════════════
# COMPOSE DEAL ANALYSIS PROMPTS
# ═══════════════════════════════════════════════════════════════════════════

def _compose_deal_prompt(source_materials, checklist):
    return _HEADER + source_materials + _OUTPUT_REQUIREMENTS + checklist + _SECTIONS_1A_THROUGH_END

DEFAULT_DEAL_ANALYSIS_PROMPT      = _compose_deal_prompt(_SOURCE_MATERIALS_US,   _CHECKLIST_US)
DEFAULT_DEAL_ANALYSIS_PROMPT_EU   = _compose_deal_prompt(_SOURCE_MATERIALS_EU,   _CHECKLIST_EU)
DEFAULT_DEAL_ANALYSIS_PROMPT_UK   = _compose_deal_prompt(_SOURCE_MATERIALS_UK,   _CHECKLIST_UK)
DEFAULT_DEAL_ANALYSIS_PROMPT_INTL = _compose_deal_prompt(_SOURCE_MATERIALS_INTL, _CHECKLIST_INTL)


# ═══════════════════════════════════════════════════════════════════════════
# CALENDAR PROMPTS (region-specific P1/P2 focus, shared inference rules)
# ═══════════════════════════════════════════════════════════════════════════

_CALENDAR_HEADER = """\
TASK: Extract Deal-Monitoring Calendar Events from M&A Filing Data

DEAL CONTEXT:
- Target: {TARGET}
- Acquirer: {ACQUIRER}
- Announcement date: {DATE}

INSTRUCTIONS:
Analyze the attached filings and research documents for the {TARGET} / {ACQUIRER} transaction. Extract the dates and deadlines that matter for actively monitoring this deal. Focus on actionable, decision-relevant events — not every date mentioned in the filings.

PRIORITY TIERS — focus your effort accordingly:

"""

_CALENDAR_P1_US = """\
P1 — CRITICAL (always extract):
These are the events that directly determine whether and when the deal closes.

Regulatory filings & deadlines (ALL jurisdictions):
For EACH regulatory filing identified in the documents, extract:
- Filing date: when the HSR / EC / CMA / ACCC / JFTC / SAMR / other notification was submitted
- Initial review expiry: infer the statutory deadline from the filing date (see inference rules below)
- Second Request / Phase II / extended review: if issued, state the date issued and infer the new expiry
- Pull-and-refile: if a pull-and-refile occurred, state the withdrawal date, refiling date, and new expiry
- Clearance / decision date: if a decision has been made, state the date and outcome
- If the exact statutory deadline cannot be computed from the documents, estimate it and mark as "estimated"

Shareholder vote: meeting date, record date, proxy mailing date
Outside date / drop-dead date: initial date and any extension triggers
Go-shop / no-shop expiry: end date of any solicitation window

"""

_CALENDAR_P1_EU = """\
P1 — CRITICAL (always extract):
These are the events that directly determine whether and when the deal closes.

Regulatory filings & deadlines (ALL jurisdictions):
For EACH regulatory filing identified in the documents, extract:
- Filing / notification date: when the EC Form CO / CMA / national authority / other notification was submitted
- Initial review expiry: infer the statutory deadline from the filing date (see inference rules below)
- Phase II / extended review: if opened, state the date and infer the new expiry deadline
- Clearance / decision date: if a decision has been made, state the date and outcome
- Commitments / remedies deadline: if the parties offered remedies, note the deadline for the remedy proposal
- If the exact statutory deadline cannot be computed from the documents, estimate it and mark as "estimated"

Shareholder approval: EGM / AGM date, record date, notice of meeting mailing date
Longstop date / end date: initial date and any extension triggers
Exclusivity period expiry: end date of any non-solicitation period

"""

_CALENDAR_P1_UK = """\
P1 — CRITICAL (always extract):
These are the events that directly determine whether and when the deal closes.

Regulatory filings & deadlines (ALL jurisdictions):
For EACH regulatory filing identified in the documents, extract:
- Filing / notification date: when the CMA / EC / other notification was submitted
- Initial review expiry: infer the statutory deadline from the filing date (see inference rules below)
- Phase 2 reference / extended review: if referred, state the date and infer the new expiry deadline
- Clearance / decision date: if a decision has been made, state the date and outcome
- If the exact statutory deadline cannot be computed from the documents, estimate it and mark as "estimated"

Takeover Panel timetable:
- PUSU (Put Up or Shut Up) deadline, if applicable
- Day 0 / Day 60 / Day 46 deadlines under the Takeover Code offer timetable (for contractual offers)

Court and scheme timetable (for schemes of arrangement):
- Convening hearing date
- Scheme meeting / general meeting date, record date
- Sanction hearing date
- Expected effective date (scheme effective / court order registered)

Longstop date: initial date and any extension triggers

"""

_CALENDAR_P1_INTL = """\
P1 — CRITICAL (always extract):
These are the events that directly determine whether and when the deal closes.

Regulatory filings & deadlines (ALL jurisdictions):
For EACH regulatory filing identified in the documents, extract:
- Filing / notification date: when the antitrust / competition authority notification was submitted (for each jurisdiction)
- Initial review expiry: infer the statutory deadline from the filing date (see inference rules below)
- Extended review / Phase II / Second Request: if issued, state the date and infer the new expiry
- Clearance / decision date: if a decision has been made, state the date and outcome
- If the exact statutory deadline cannot be computed from the documents, estimate it and mark as "estimated"

Shareholder approval: meeting date, record date, notice / circular mailing date
Longstop date / outside date / drop-dead date: initial date and any extension triggers

"""

_CALENDAR_P2_US = """\
P2 — IMPORTANT (extract when found):
These affect deal timing, valuation, or risk assessment.

Earnings dates: next quarterly earnings for both target and acquirer (relevant for MAE analysis and market price movements)
Dividend dates: ex-dividend date, record date, payment date for target (affects deal economics)
SEC filing dates: when DEFM14A / S-4 / SC 14D-9 was filed, and any SEC comment / review periods
Proxy / registration statement: initial filing date, any amendments, effectiveness date
Financing deadlines: debt commitment expiry, marketing period end
Appraisal rights deadline: last date to exercise appraisal/dissenter rights
Conditions precedent: any specific dated conditions (third-party consents, regulatory approvals from non-antitrust bodies)

"""

_CALENDAR_P2_EU = """\
P2 — IMPORTANT (extract when found):
These affect deal timing, valuation, or risk assessment.

Earnings dates: next quarterly/half-year earnings for both target and acquirer (relevant for MAC analysis and share price movements)
Dividend dates: ex-dividend date, record date, payment date for target (affects deal economics)
Shareholder circular / offer document: publication date, any supplements or amendments
Financing deadlines: commitment letter expiry, certain funds period end
National authority filings: any parallel national competition authority review deadlines
Conditions precedent: any specific dated conditions (third-party consents, foreign investment screening, sectoral regulatory approvals)

"""

_CALENDAR_P2_UK = """\
P2 — IMPORTANT (extract when found):
These affect deal timing, valuation, or risk assessment.

Earnings dates: next reporting dates for both target and acquirer (relevant for MAC analysis and share price movements)
Dividend dates: ex-dividend date, record date, payment date for target (affects deal economics)
Scheme document / offer document: publication date, any revisions
Financing: certain funds confirmation, financing commitment expiry
Takeover Panel: any other Panel deadlines, competition reference period
Conditions precedent: any specific dated conditions (FCA/PRA approval, foreign investment screening, sectoral regulatory approvals)

"""

_CALENDAR_P2_INTL = """\
P2 — IMPORTANT (extract when found):
These affect deal timing, valuation, or risk assessment.

Earnings dates: next reporting dates for both target and acquirer (relevant for MAC/MAE analysis)
Dividend dates: ex-dividend date, record date, payment date for target (affects deal economics)
Offer document / shareholder circular: publication date, any supplements
Financing deadlines: commitment expiry, certain funds period
Conditions precedent: any specific dated conditions (foreign investment screening, sectoral regulatory approvals, third-party consents)

"""

_CALENDAR_P3_AND_RULES = """\
P3 — CONTEXT (extract only if clearly stated):
Background events that complete the timeline.

Announcement / signing date
Board approval dates
Fairness opinion dates
Material litigation hearing dates related to the deal

DO NOT EXTRACT:
- Generic corporate calendar dates unrelated to the deal
- Historical dates from company history or prior transactions
- Dates from boilerplate legal language (e.g., "within 30 days of the date hereof" without a specific date)
- Immaterial administrative deadlines

INFERENCE RULES:
When a regulatory filing date is stated but the statutory deadline is not explicitly given, compute it:
- US HSR: initial waiting period expires 30 calendar days after filing. A pull-and-refile HSR will expire 30 days after the pull-and-refile date, which is usually the date at which the initial filing expires. If a Second Request is issued, the new waiting period expires 30 days after the date of substantial compliance.
- EU (EC): Phase I is 25 working days from notification. If a Phase II investigation is opened, it is 90 working days from the opening decision (extendable by 15 working days if remedies are offered, or 20 working days at the parties' request).
- UK (CMA): Phase 1 is 40 working days from notification. Phase 2 is 24 weeks from the Phase 2 reference date (extendable by 8 weeks).
- Australia (ACCC): informal review has no statutory deadline; note any publicly stated timeline.
- Japan (JFTC): Phase I is 30 calendar days from acceptance of notification. Phase II is 120 calendar days.
- China (SAMR): Phase I is 30 calendar days from acceptance. Phase II is 90 calendar days (extendable by 60).
Mark all inferred deadlines as "estimated" and state the calculation basis.

OUTPUT FORMAT (JSON):
{{
  "events": [
    {{
      "date": "YYYY-MM-DD",
      "title": "Short event title",
      "type": "regulatory|shareholder|closing|deadline|financing|earnings|dividend|filing|court",
      "priority": "P1|P2|P3",
      "status": "confirmed|estimated|past",
      "description": "What this event is, why it matters, and how it was derived (for estimated dates)",
      "source": "Which filing or document this was found in"
    }}
  ]
}}

Sort events chronologically. For each regulatory jurisdiction, group the filing-expiry-decision sequence together in the description so the full timeline is clear."""


def _compose_calendar_prompt(p1, p2):
    return _CALENDAR_HEADER + p1 + p2 + _CALENDAR_P3_AND_RULES

DEFAULT_CALENDAR_PROMPT      = _compose_calendar_prompt(_CALENDAR_P1_US,   _CALENDAR_P2_US)
DEFAULT_CALENDAR_PROMPT_EU   = _compose_calendar_prompt(_CALENDAR_P1_EU,   _CALENDAR_P2_EU)
DEFAULT_CALENDAR_PROMPT_UK   = _compose_calendar_prompt(_CALENDAR_P1_UK,   _CALENDAR_P2_UK)
DEFAULT_CALENDAR_PROMPT_INTL = _compose_calendar_prompt(_CALENDAR_P1_INTL, _CALENDAR_P2_INTL)


# ═══════════════════════════════════════════════════════════════════════════
# ALL DEFAULTS (keyed for DB seeding)
# ═══════════════════════════════════════════════════════════════════════════

ALL_DEFAULT_PROMPTS = {
    'deal_analysis':      ('Deal Analysis — US',            DEFAULT_DEAL_ANALYSIS_PROMPT),
    'deal_analysis_eu':   ('Deal Analysis — EU',            DEFAULT_DEAL_ANALYSIS_PROMPT_EU),
    'deal_analysis_uk':   ('Deal Analysis — UK',            DEFAULT_DEAL_ANALYSIS_PROMPT_UK),
    'deal_analysis_intl': ('Deal Analysis — International', DEFAULT_DEAL_ANALYSIS_PROMPT_INTL),
    'calendar_events':      ('Calendar Events — US',            DEFAULT_CALENDAR_PROMPT),
    'calendar_events_eu':   ('Calendar Events — EU',            DEFAULT_CALENDAR_PROMPT_EU),
    'calendar_events_uk':   ('Calendar Events — UK',            DEFAULT_CALENDAR_PROMPT_UK),
    'calendar_events_intl': ('Calendar Events — International', DEFAULT_CALENDAR_PROMPT_INTL),
}
