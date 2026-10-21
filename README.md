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

- **ESPN** supplies scoreboards, team records, completed schedules, and team-tagged league news. Requests are cached at the provider boundary; schedules and news use longer cache windows than live scores.
- **MongoDB** stores accounts, favorite teams, and completed game snapshots. Historical game documents are insert-only so later refreshes do not overwrite the archived result. Set `MONGODB_URI` and optionally `MONGODB_DB`.
- **OpenRouter** is called on demand from the matchup analysis panel. Set `OPENROUTER_API_KEY` and optionally `OPENROUTER_MODEL`. The response is requested as JSON Schema and validated before it reaches the client.
- **Stripe** checkout is available when `STRIPE_SECRET_KEY` and `STRIPE_PRICE_ID` are configured. Subscription entitlements and webhook reconciliation are not implemented yet.

For account sessions, set `AUTH_SECRET` to a random value of at least 32 characters. Example:

```bash
openssl rand -base64 32
```

Copy the result into `.env.local`. Never commit `.env.local` or production keys.

## Prediction model

The baseline starts at an even matchup, adds 40% of the season win-rate gap and 20% of the last-five win-rate gap when both teams have recent results, then applies a 3.5 percentage-point home advantage. Output is clamped to a 22%-78% range. The shown confidence label is derived from that probability; it is not a calibrated guarantee. AI analysis is a separate, on-demand layer that receives the same records plus team-tagged ESPN headlines. It is instructed to identify missing injury and starting-lineup information rather than invent it.

ESPN availability and completeness vary by league and game. Starting lineups and injury reports are not assumed to be present in the generic feed. Predictions are informational estimates, not betting advice or guarantees.