import type { Quote } from "@/core/orders";
import { previewQuote } from "@/core/trade/pricing";
import type { Side } from "@/core/trade/types";
import type { CreateQuoteRequest } from "@/features/orders/order.contract";
import { HttpError } from "@/server/lib/http";
import type { LimitService } from "@/server/limits/limit-service";
import type { RateProvider } from "@/server/rates/rate-provider";
import type { QuoteRepository } from "./quote-repository";

/** Buy quotes are short (MoMo prompt); sell quotes match the invoice expiry. */
export const QUOTE_TTL_SECONDS: Record<Side, number> = { buy: 90, sell: 15 * 60 };

export class QuoteService {
  constructor(
    private readonly quotes: QuoteRepository,
    private readonly rates: RateProvider,
    private readonly limits?: Pick<LimitService, "checkQuote">,
  ) {}

  async create({ side, amount, unit }: CreateQuoteRequest, now = new Date()): Promise<Quote> {
    const rateUgxPerBtc = await this.rates.getUgxPerBtc();
    const preview = previewQuote({ side, amount, unit, rateUgxPerBtc });
    if (!preview) throw new HttpError(422, "Enter an amount to get a quote");
    await this.limits?.checkQuote(side, preview.valueUgx);

    const quote: Quote = {
      ...preview,
      id: crypto.randomUUID(),
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + QUOTE_TTL_SECONDS[side] * 1000).toISOString(),
    };
    await this.quotes.save(quote);
    return quote;
  }

  /** Reads a quote without claiming it. */
  find(id: string) {
    return this.quotes.find(id);
  }

  /** Returns the quote and marks it used, or throws if missing, expired or reused. */
  async claim(id: string, now = new Date()): Promise<Quote> {
    const quote = await this.quotes.find(id);
    if (!quote) throw new HttpError(404, "Quote not found");
    if (new Date(quote.expiresAt) <= now) throw new HttpError(410, "This quote has expired. Please re-quote.");
    if (!(await this.quotes.claim(id))) throw new HttpError(409, "This quote was already used");
    return quote;
  }
}
