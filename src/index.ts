import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-frankfurter-exchange-rates";
const VERSION = "0.1.0";
const SUBJECT_KIND = "frankfurter.exchange_rate";
const DEFAULT_API_URL = "https://api.frankfurter.dev/v2";
const DEFAULT_BASE = "USD";
const DEFAULT_QUOTES = "EUR,GBP,JPY,CAD,AUD";

interface Config {
  apiUrl: string;
  base: string;
  quotes: string;
  date?: string;
  providers?: string;
  minRate?: number;
  maxRate?: number;
  localQuery?: string;
  limit: number;
}

interface ExchangeRateRecord {
  date: string;
  base: string;
  quote: string;
  rate: number;
  providers?: string[];
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeApiUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readNumber(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? value : undefined;
}

function readCurrency(raw: string | undefined, fallback: string): string {
  const value = raw?.trim().toUpperCase();
  return value && /^[A-Z]{3}$/.test(value) ? value : fallback;
}

function normalizeCurrencyList(raw: string | undefined, fallback: string): string {
  const values = (raw ?? fallback)
    .split(",")
    .map((value) => value.trim().toUpperCase())
    .filter((value) => /^[A-Z]{3}$/.test(value));
  return [...new Set(values)].join(",") || fallback;
}

function isDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

function readConfig(): Config {
  return {
    apiUrl: normalizeApiUrl(optionalEnv("FRANKFURTER_EXCHANGE_RATES_API_URL"), DEFAULT_API_URL),
    base: readCurrency(optionalEnv("FRANKFURTER_EXCHANGE_RATES_BASE"), DEFAULT_BASE),
    quotes: normalizeCurrencyList(optionalEnv("FRANKFURTER_EXCHANGE_RATES_QUOTES"), DEFAULT_QUOTES),
    date: isDate(optionalEnv("FRANKFURTER_EXCHANGE_RATES_DATE")) ? optionalEnv("FRANKFURTER_EXCHANGE_RATES_DATE") : undefined,
    providers: optionalEnv("FRANKFURTER_EXCHANGE_RATES_PROVIDERS"),
    minRate: readNumber(optionalEnv("FRANKFURTER_EXCHANGE_RATES_MIN_RATE")),
    maxRate: readNumber(optionalEnv("FRANKFURTER_EXCHANGE_RATES_MAX_RATE")),
    localQuery: optionalEnv("FRANKFURTER_EXCHANGE_RATES_LOCAL_QUERY"),
    limit: readPositiveInt(optionalEnv("FRANKFURTER_EXCHANGE_RATES_LIMIT"), 20, 100),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function frankfurterExchangeRateSubjectId(record: ExchangeRateRecord): string {
  return `${SUBJECT_KIND}:${encodePart(record.date)}:${encodePart(record.base)}:${encodePart(record.quote)}`;
}

function parseFrankfurterExchangeRateSubjectId(id: string): { date: string; base: string; quote: string } {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const parts = raw.split(":");
  const date = decodePart(parts[0] ?? "").trim();
  const base = decodePart(parts[1] ?? "").trim().toUpperCase();
  const quote = decodePart(parts[2] ?? "").trim().toUpperCase();
  if (!isDate(date) || !/^[A-Z]{3}$/.test(base) || !/^[A-Z]{3}$/.test(quote)) {
    throw new Error(`expected id '${SUBJECT_KIND}:<date>:<base>:<quote>', got '${id}'`);
  }
  return { date, base, quote };
}

function normalized(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function rateTimestamp(date: string, fallback = new Date().toISOString()): string {
  return isDate(date) ? `${date}T00:00:00.000Z` : fallback;
}

function nativeStatus(config: Config): string {
  return config.date ? "historical" : "latest";
}

function statusFromRecord(_record: ExchangeRateRecord): SubjectStatus {
  return "ready";
}

function priorityFromRecord(record: ExchangeRateRecord): number {
  if (record.quote === "EUR" || record.quote === "GBP") return 1;
  if (record.quote === "JPY" || record.quote === "CAD" || record.quote === "AUD") return 2;
  return 3;
}

function formatRate(record: ExchangeRateRecord): string {
  return `${record.rate} ${record.quote} per ${record.base}`;
}

function labelsFromRecord(config: Config, record: ExchangeRateRecord): string[] {
  const labels = new Set<string>([
    "frankfurter",
    "exchange-rate",
    `base:${normalized(record.base) ?? "unknown"}`,
    `quote:${normalized(record.quote) ?? "unknown"}`,
    `date:${record.date}`,
    nativeStatus(config),
  ]);
  for (const provider of record.providers ?? []) labels.add(`provider:${normalized(provider) ?? "unknown"}`);
  return [...labels];
}

function subjectFromRecord(config: Config, record: ExchangeRateRecord, fetchedAt = new Date().toISOString()): Subject {
  return {
    id: frankfurterExchangeRateSubjectId(record),
    kind: SUBJECT_KIND,
    title: `${record.base}/${record.quote} exchange rate ${record.date}`,
    description: `${formatRate(record)} on ${record.date}`,
    status: statusFromRecord(record),
    created_at: rateTimestamp(record.date, fetchedAt),
    updated_at: fetchedAt,
    labels: labelsFromRecord(config, record),
    assignee: "Frankfurter",
    url: "https://frankfurter.dev/",
    native_status: nativeStatus(config),
    priority: priorityFromRecord(record),
    custom: {
      date: record.date,
      base: record.base,
      quote: record.quote,
      rate: record.rate,
      providers: record.providers,
      raw: record,
    },
  };
}

function listLimit(params: SubjectListParams, fallback: number): number {
  const value = params.limit;
  if (value === undefined || !Number.isFinite(value) || value < 1) return fallback;
  return Math.min(Math.trunc(value), fallback);
}

function matchesConfiguredFilters(config: Config, record: ExchangeRateRecord): boolean {
  if (!isDate(record.date)) return false;
  if (config.minRate !== undefined && record.rate < config.minRate) return false;
  if (config.maxRate !== undefined && record.rate > config.maxRate) return false;
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    record.date,
    record.base,
    record.quote,
    String(record.rate),
    nativeStatus(config),
    ...(record.providers ?? []),
  ].filter((value) => value !== undefined).join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, record: ExchangeRateRecord, params: SubjectListParams): boolean {
  if (!matchesConfiguredFilters(config, record)) return false;
  const subject = subjectFromRecord(config, record);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((labelName) => labels.has(labelName))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((labelName) => labels.has(labelName))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

class FrankfurterExchangeRatesClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`,
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`Frankfurter API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }

  async list(): Promise<ExchangeRateRecord[]> {
    const records = await this.requestJson<ExchangeRateRecord[]>("/rates", {
      base: this.config.base,
      quotes: this.config.quotes,
      date: this.config.date,
      providers: this.config.providers,
    });
    return records.slice(0, this.config.limit);
  }

  async get(date: string, base: string, quote: string): Promise<ExchangeRateRecord> {
    return this.requestJson<ExchangeRateRecord>(`/rate/${encodeURIComponent(base)}/${encodeURIComponent(quote)}`, {
      date,
      providers: this.config.providers,
    });
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: FrankfurterExchangeRatesClient; config: Config } | null = null;
  const runtime = (): { client: FrankfurterExchangeRatesClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new FrankfurterExchangeRatesClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const records = await client.list();
      return {
        subjects: records
          .filter((record) => matchesFilters(config, record, params))
          .map((record) => subjectFromRecord(config, record))
          .slice(0, listLimit(params, config.limit)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      const parsed = parseFrankfurterExchangeRateSubjectId(params.id);
      return subjectFromRecord(config, await client.get(parsed.date, parsed.base, parsed.quote));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["latest", "historical"],
        status_dispatch_hints: [
          { native_status: "latest", status: "ready" },
          { native_status: "historical", status: "ready" },
        ],
        custom_fields: ["date", "base", "quote", "rate", "providers", "raw"],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.list();
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  FrankfurterExchangeRatesClient,
  formatRate,
  frankfurterExchangeRateSubjectId,
  labelsFromRecord,
  listLimit,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  normalizeCurrencyList,
  parseFrankfurterExchangeRateSubjectId,
  priorityFromRecord,
  rateTimestamp,
  readCurrency,
  statusFromRecord,
  subjectFromRecord,
};

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "Frankfurter exchange rates subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "FRANKFURTER_EXCHANGE_RATES_API_URL", description: `Optional Frankfurter API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "FRANKFURTER_EXCHANGE_RATES_BASE", description: `Optional base currency. Defaults to ${DEFAULT_BASE}.`, required: false },
    { name: "FRANKFURTER_EXCHANGE_RATES_QUOTES", description: `Optional comma-separated quote currencies. Defaults to ${DEFAULT_QUOTES}.`, required: false },
    { name: "FRANKFURTER_EXCHANGE_RATES_DATE", description: "Optional historical date, formatted YYYY-MM-DD. Defaults to latest available rates.", required: false },
    { name: "FRANKFURTER_EXCHANGE_RATES_PROVIDERS", description: "Optional comma-separated provider keys passed to Frankfurter.", required: false },
    { name: "FRANKFURTER_EXCHANGE_RATES_MIN_RATE", description: "Optional local minimum numeric rate filter.", required: false },
    { name: "FRANKFURTER_EXCHANGE_RATES_MAX_RATE", description: "Optional local maximum numeric rate filter.", required: false },
    { name: "FRANKFURTER_EXCHANGE_RATES_LOCAL_QUERY", description: "Optional local text query applied to exchange-rate rows after fetch.", required: false },
    { name: "FRANKFURTER_EXCHANGE_RATES_LIMIT", description: "Optional maximum exchange-rate row count from 1 to 100. Defaults to 20.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
