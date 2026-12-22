# Pattern-learning workflow with Claude

This is the recipe for adding a new pattern to `patterns/`
with Claude Code (Cowork 不改檔，分工見 `PROJECT_CONTEXT.md` § 1.5). Goal: turn a real example
page into a validated catalog entry, committed with a `WORKLOG.md` line,
in one short session.

## Architecture quick refresher (v0.3)

```
patterns/
├── catalog.js      ← THE master list of every test (universal fields)
├── viewer.js       ← Manifest: ids the viewer renders + page/col/section
├── normalizers.js  ← Named transform functions (wbcCount, plateletCount)
├── computed.js     ← Derived-value formulas (eGFR, URR, Ca×P, CKD staging,
│                      hepatitis display, PSA ratio) — 13 entries
├── index.js        ← resolveManifest + byId + version export
└── schema.js       ← validation helpers
scripts/
├── validate.js     ← `npm run validate`
└── build-json.js   ← `npm run build-json` → dist/patterns.json
dist/
└── patterns.json   ← runtime artifact (COMMITTED — viewer fetches this from GitHub)
```

Adding a pattern can mean either of two things:

| Goal | What changes |
|------|--------------|
| Detect AND show in viewer printout | catalog.js + viewer.js |
| Detect ONLY (track-only / shadow)    | catalog.js (no manifest entry) |

`scripts/validate.js` lists track-only ids so you can see at a glance
which catalog entries are not rendered.

## Two ways to give Claude the example

### Option A (preferred) — Live fetch via Claude in Chrome

The Claude Chrome extension runs in *your* browser on *your* machine —
which sits on the hospital intranet. So Claude can navigate directly to
the ernode URL and read the page, even though Claude's sandbox can't
reach `ernode.vghb12.*.gov.tw` itself.

**Requirements:**
- The Claude Chrome extension is installed and authenticated.
- Chrome is open AND your machine is currently on the hospital network
  for the right hospital (vhtt or vhyl).

**Invocation template:**

> Fetch chartno **[病歷號]** at hospital **yl** and add a pattern for
> **Vitamin D**.
> Sample value should be around **24 ng/mL**.
> I want it rendered in **viewer** (page 1, col 3, section "維生素").
> *(Or "Detection only — don't add to any manifest.")*

What Claude does:

1. Opens a new tab and navigates to
   `http://ernode.vghb12.vhyl.gov.tw:8000/order/get_lab_orders?chartno=[病歷號]&opsid=<your-opsid>`
   (uses your OPSID from the chat; asks if it's not already known).
2. Walks any pagination (`>>` links) until it finds an order whose
   `reportText` contains the test name or expected label.
3. Extracts the relevant `tr.Row` and shows you the captured `reportText`.
4. Proposes a regex + display fields.
5. Validates the regex against the captured text — shows the captured
   value back to you for verification.
6. After you confirm: edits `catalog.js`, optionally edits the relevant
   manifest, runs `validate`, appends to `WORKLOG.md`, hands you a
   `git push` snippet.

**Privacy note:**
Real values flow into the conversation while Claude reads the page. The
repo never sees raw values — only the regex pattern + an *anonymised*
sample fragment in `notes` (e.g. `// Sample: "Vit. D-25(OH): 24.6"`).
If you'd like to clear the conversation after, do so — patterns survive
in the repo regardless.

### Option B (fallback) — Save the HTML, hand over the file

Use this when:
- Chrome extension isn't installed / authenticated, or
- You're not on the hospital network right now (working from home), or
- You want a permanent local archive of an interesting case.

**Workflow:**

1. In Chrome, view the ernode page for the chartno you care about.
2. `Ctrl+S` → "Webpage, HTML only" → save into
   `examples/`. Name it anything; the folder is
   gitignored so nothing escapes.
3. Send Claude:

   > Add a pattern for **Vitamin D**.
   > Example saved at `examples/[病歷號]-2026-04.html`.
   > Hospital: **yl**. Expected value ~24 ng/mL.
   > Render in viewer (page 1, col 3, section "維生素").

Claude reads the file via the `Read` tool and proceeds the same way as
Option A from step 3 onwards.

## Privacy

**Saved pages and live-fetched pages both contain PHI.** The repo's
`.gitignore` covers the saved-page case:
- `examples/` — entire folder gitignored
- `*-chartno-*.{html,json}` and `*.real.*` — gitignored anywhere

For live-fetched pages, the data lives only in the Cowork conversation —
it never reaches the repo. Catalog entries should never include raw
chartnos, real names, or full report texts; only an anonymised regex
sample (`// Sample: "WBC: 6.87"`) in the `notes` field is appropriate.

## Confirming and committing

Once you approve the proposed regex, Claude:

1. Edits `patterns/catalog.js` — appends the new entry in the appropriate
   clinical section. Sets `notes` if there's anything tricky about the
   regex (alternation, lookarounds, label variants).
2. If the entry should be rendered, edits the appropriate manifest:
   - `patterns/viewer.js` — adds `{id:'<id>', page:?, col:?, section:'…'}`
     and any per-app overrides (e.g. tighter hi/lo for outpatient context).
3. Runs `npm run release`: validates the catalog, runs the reference-range
   tests, rebuilds `dist/patterns.json` and the bundled `mapping.js`.
4. Appends a `WORKLOG.md` entry:

   ```markdown
   ## YYYY-MM-DD — Added <id>
   - Author: claude (with YC)
   - Hospital scope: <tt | yl | both>
   - Catalog entry: <id> (<category>)
   - Manifest: <viewer | none — track-only>
   - Rationale: <one line>
   - Validation: <anonymised sample> → <captured value>
   ```

5. Commits, and asks before pushing to `main`.

## Updating an existing pattern

When a hospital changes a label (e.g. `Hb:` → `HGB:`) and the existing
regex stops matching:

> Pattern `<id>` no longer matches at hospital `<tt|yl>`.
> Fetch chartno **[病歷號]** at **yl** and propose a fix.
> *(Or: example saved at `examples/<file>.html`.)*

Claude reads the example, proposes an updated regex (preferring
**alternation** so old-format data still parses), validates against both
old and new fragments if both are available, edits `catalog.js`, and
adds a WORKLOG entry explaining *what changed and why*.

## When the regex is tricky

For genuinely ambiguous cases (multiple unit conventions, similar labels
that should NOT match, comparison-operator results like `<5.0` or `>2000`):

- Claude shows 2-3 candidate regexes with their match counts on the example.
- Asks you to pick or describe an additional constraint.
- Adds a `normalize` function if unit-conversion is needed (see existing
  `WBC` and `Platelet` for examples — they handle `/µL` ↔ `×10³/µL`).
- Documents the choice in the entry's `notes` field.

## Troubleshooting

| Symptom | Likely cause |
|---------|--------------|
| Live fetch fails with "tab won't load" | Chrome isn't on the hospital network, or wrong hospital subdomain (vhtt vs vhyl). |
| Live fetch returns the login page | Your OPSID is wrong or expired. Send Claude the correct OPSID. |
| `validate.js` reports duplicate id | Catalog already has that id — update the existing entry instead of adding a new one. |
| `validate.js` reports manifest id not in catalog | You added a manifest entry without first adding to the catalog. |
| Regex compiles but matches nothing | Check for hidden whitespace or full-width characters; inspect the actual `reportText` Claude extracted. |
| Regex matches the *wrong* thing | Add a negative lookahead, anchor on a non-capturing prefix, or use `\b` word boundaries. |
| Value is captured with `< ` prefix | Use `([<>=]?\s*[\d.]+)` and strip the operator in `normalize`. |

## Single-source guarantee

`patterns/` is the only place to edit. `npm run release` regenerates
`dist/patterns.json` (fetched by clinics within 24h) and `mapping.js` /
`normalizers.js` / `patterns-computed.js` (offline fallback). Commit them together.

## Track-only patterns FAQ

> *I want pattern detection but no UI rendering. How?*

Add the entry to `catalog.js`. Don't list it in `viewer.js`. Run `npm run validate` — it will report the new id under
"track-only catalog ids".

> *I want to show a track-only pattern in the report later.*

Just add a manifest entry referencing its id. No catalog change needed.
