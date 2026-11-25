/** Adapter boundary: any rate source (exchange feed, median of feeds, mock) implements this. */
export interface RateProvider {
  getUgxPerBtc(): Promise<number>;
}
