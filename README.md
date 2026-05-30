# animus-subject-frankfurter-exchange-rates

Frankfurter exchange rates subject backend plugin for Animus.

This plugin reads the public Frankfurter v2 API and exposes each configured base/quote rate row as a `frankfurter.exchange_rate` subject. It defaults to USD quotes for EUR, GBP, JPY, CAD, and AUD.

## Install

```sh
animus plugin install launchapp-dev/animus-subject-frankfurter-exchange-rates
```

## Use

```sh
animus subject list --kind frankfurter.exchange_rate --limit 5 --json
```

```sh
animus subject get --kind frankfurter.exchange_rate --id frankfurter.exchange_rate:2026-05-29:USD:EUR --json
```

## Configuration

- `FRANKFURTER_EXCHANGE_RATES_API_URL`: optional Frankfurter API base URL. Defaults to `https://api.frankfurter.dev/v2`.
- `FRANKFURTER_EXCHANGE_RATES_BASE`: optional base currency. Defaults to `USD`.
- `FRANKFURTER_EXCHANGE_RATES_QUOTES`: optional comma-separated quote currencies. Defaults to `EUR,GBP,JPY,CAD,AUD`.
- `FRANKFURTER_EXCHANGE_RATES_DATE`: optional historical date, formatted `YYYY-MM-DD`. Defaults to latest available rates.
- `FRANKFURTER_EXCHANGE_RATES_PROVIDERS`: optional comma-separated provider keys passed to Frankfurter.
- `FRANKFURTER_EXCHANGE_RATES_MIN_RATE`: optional local minimum numeric rate filter.
- `FRANKFURTER_EXCHANGE_RATES_MAX_RATE`: optional local maximum numeric rate filter.
- `FRANKFURTER_EXCHANGE_RATES_LOCAL_QUERY`: optional local text query applied to exchange-rate rows after fetch.
- `FRANKFURTER_EXCHANGE_RATES_LIMIT`: optional maximum exchange-rate row count from 1 to 100. Defaults to 20.

## Source

- Frankfurter API documentation: https://frankfurter.dev/
- Frankfurter public API: https://api.frankfurter.dev/v2
