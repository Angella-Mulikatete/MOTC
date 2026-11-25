/** Caches an OAuth-style access token, refreshing a minute early and de-duplicating concurrent fetches. */
export class TokenCache {
  private token?: { value: string; expiresAt: number };
  private inflight?: Promise<string>;

  constructor(private readonly fetchToken: () => Promise<{ token: string; expiresInSec: number }>) {}

  async get(): Promise<string> {
    if (this.token && Date.now() < this.token.expiresAt - 60_000) return this.token.value;
    this.inflight ??= this.fetchToken()
      .then(({ token, expiresInSec }) => {
        this.token = { value: token, expiresAt: Date.now() + expiresInSec * 1000 };
        return token;
      })
      .finally(() => (this.inflight = undefined));
    return this.inflight;
  }

  /** Forget the token (e.g. after a 401) so the next call fetches a fresh one. */
  clear() {
    this.token = undefined;
  }
}
