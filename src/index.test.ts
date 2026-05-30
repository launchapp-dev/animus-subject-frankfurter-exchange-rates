import { describe, expect, it } from "vitest";
import {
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
  subjectFromRecord,
} from "./index";

const config = {
  apiUrl: "https://api.frankfurter.dev/v2",
  base: "USD",
  quotes: "EUR,GBP,JPY,CAD,AUD",
  limit: 20,
};

const record = {
  date: "2026-05-29",
  base: "USD",
  quote: "EUR",
  rate: 0.8583,
};

describe("Frankfurter exchange rate helpers", () => {
  it("builds ids and parses ids", () => {
    expect(frankfurterExchangeRateSubjectId(record)).toBe("frankfurter.exchange_rate:2026-05-29:USD:EUR");
    expect(parseFrankfurterExchangeRateSubjectId("frankfurter.exchange_rate:2026-05-29:USD:EUR")).toEqual({ date: "2026-05-29", base: "USD", quote: "EUR" });
    expect(readCurrency("eur", "USD")).toBe("EUR");
    expect(readCurrency("bad1", "USD")).toBe("USD");
    expect(normalizeCurrencyList(" eur,gbp,eur,bad1 ", "JPY")).toBe("EUR,GBP");
  });

  it("maps records to subjects", () => {
    const subject = subjectFromRecord(config, record, "2026-05-30T00:00:00.000Z");
    expect(subject.kind).toBe("frankfurter.exchange_rate");
    expect(subject.title).toBe("USD/EUR exchange rate 2026-05-29");
    expect(subject.status).toBe("ready");
    expect(subject.native_status).toBe("latest");
    expect(subject.priority).toBe(1);
    expect(subject.custom?.rate).toBe(0.8583);
  });

  it("formats rates, timestamps, and status", () => {
    expect(rateTimestamp("2026-05-29")).toBe("2026-05-29T00:00:00.000Z");
    expect(formatRate(record)).toBe("0.8583 EUR per USD");
    expect(nativeStatus(config)).toBe("latest");
    expect(nativeStatus({ ...config, date: "2026-05-29" })).toBe("historical");
    expect(priorityFromRecord({ ...record, quote: "AUD" })).toBe(2);
  });

  it("labels and filters records", () => {
    expect(labelsFromRecord(config, record)).toContain("quote:eur");
    expect(matchesConfiguredFilters({ ...config, minRate: 0.5, maxRate: 1, localQuery: "eur" }, record)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, minRate: 2 }, record)).toBe(false);
    expect(matchesFilters(config, record, { labels_all: ["frankfurter", "latest"] })).toBe(true);
    expect(matchesFilters(config, record, { assignee: ["Other"] })).toBe(false);
    expect(listLimit({ limit: 2 }, 20)).toBe(2);
    expect(listLimit({ limit: 500 }, 20)).toBe(20);
  });
});
