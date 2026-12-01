import { HttpError } from "@/server/lib/http";

/** Adapter boundary: any rate source (exchange feed, median of feeds, mock) implements this. */
export interface RateProvider {
  getUgxPerBtc(): Promise<number>;
}

/** No trustworthy rate right now: quoting stops (503) rather than pricing on stale or missing data. */
export class RatesUnavailableError extends HttpError {
  constructor(readonly detail: string) {
    super(503, "Rates are temporarily unavailable. Please try again shortly.");
    this.name = "RatesUnavailableError";
  }
}
