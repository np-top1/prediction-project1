# Fieldnotes Sports

A sports dashboard for NBA, NHL, MLB, and NFL scores, explainable baseline picks, team news, recent form, and optional structured AI analysis.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`. The scoreboard fetches ESPN data on load, on manual refresh, and every 60 seconds. Without a working ESPN feed, the NBA board uses sample data and is labeled as a preview.

## Services

- **ESPN** supplies scoreboards, team records, completed schedules, and team-tagged league news. The MLB intelligence desk also displays recent ESPN MLB headlines.
- **MLB Stats API** supplies the official transaction feed used by the MLB intelligence desk. The desk checks the last 30 days of player moves and labels forecast estimates separately from reported facts.
- **MongoDB** stores accounts, favorite teams, completed game snapshots, and generated MLB forecast snapshots in `mlbForecasts`. Historical game documents are insert-only so later refreshes do not overwrite the archived result. Set `MONGODB_URI` and optionally `MONGODB_DB`; forecast generation still works without MongoDB, but snapshots will not persist.
- **OpenRouter** is called on demand from the matchup analysis panel. Set `OPENROUTER_API_KEY` and optionally `OPENROUTER_MODEL`. The response is requested as JSON Schema and validated before it reaches the client.
- **Modal** can provide MLB forecasts instead of OpenRouter. Set `MODAL_MLB_PREDICTIONS_URL` to a deployed Modal HTTP endpoint and optionally `MODAL_API_KEY` for bearer authentication. Modal receives `{"snapshot": {...}}` containing recent official transactions and ESPN headlines/summaries, and must return `{"predictions": [...]}`. Each of up to five predictions has `topic` (`signings`, `labor`, `season`, `awards`, or `other`), `title`, integer `likelihood` from 0 to 100, `stance` (`Likely`, `Possible`, `Unlikely`, or `Too early`), `horizon`, `rationale`, and 1-3 `evidence` strings. Evidence must exactly match a transaction description, article headline, or article summary in the snapshot; unsupported forecasts should be omitted. When a Modal URL is configured it is the active MLB forecast provider; otherwise OpenRouter is used if configured.
- **Stripe** checkout is available when `STRIPE_SECRET_KEY` and `STRIPE_PRICE_ID` are configured. Subscription entitlements and webhook reconciliation are not implemented yet.

For account sessions, set `AUTH_SECRET` to a random value of at least 32 characters. Example:

```bash
openssl rand -base64 32
```

Copy the result into `.env.local`. Never commit `.env.local` or production keys.

## Prediction model

The baseline starts at an even matchup, adds 40% of the season win-rate gap and 20% of the last-five win-rate gap when both teams have recent results, then applies a 3.5 percentage-point home advantage. Output is clamped to a 22%-78% range. The shown confidence label is derived from that probability; it is not a calibrated guarantee. AI analysis is a separate, on-demand layer that receives the same records plus team-tagged ESPN headlines. It is instructed to identify missing injury and starting-lineup information rather than invent it.

ESPN and MLB feed availability and completeness vary. Starting lineups and injury reports are not assumed to be present in the generic feed. MLB AI forecasts only receive the available transactions and article headlines/summaries, and must not present an unreported signing or labor decision as fact. Predictions are informational estimates, not betting advice or guarantees.