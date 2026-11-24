import type { RateProvider } from "./rate-provider";

/** Fixed rate from the design until a real feed is wired in. */
export class MockRateProvider implements RateProvider {
  constructor(private readonly ugxPerBtc = 330_000_000) {}

  async getUgxPerBtc() {
    return this.ugxPerBtc;
  }
}
