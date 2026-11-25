// Operations verified against Blink's live schema (introspection, Nov 2026).

export const INVOICE_CREATE = /* GraphQL */ `
  mutation InvoiceCreate($input: LnInvoiceCreateInput!) {
    lnInvoiceCreate(input: $input) {
      errors { message }
      invoice { paymentRequest paymentHash satoshis }
    }
  }
`;

export const INVOICE_STATUS = /* GraphQL */ `
  query InvoiceStatus($input: LnInvoicePaymentStatusByHashInput!) {
    lnInvoicePaymentStatusByHash(input: $input) { status paymentPreimage }
  }
`;

export const FEE_PROBE = /* GraphQL */ `
  mutation FeeProbe($input: LnInvoiceFeeProbeInput!) {
    lnInvoiceFeeProbe(input: $input) { amount errors { message } }
  }
`;

export const PAYMENT_SEND = /* GraphQL */ `
  mutation PaymentSend($input: LnInvoicePaymentInput!) {
    lnInvoicePaymentSend(input: $input) {
      status
      errors { message }
      transaction {
        settlementFee
        settlementVia { ... on SettlementViaLn { preImage } ... on SettlementViaIntraLedger { preImage } }
      }
    }
  }
`;

export const BALANCE = /* GraphQL */ `
  query Balance {
    me { defaultAccount { wallets { id walletCurrency balance } } }
  }
`;
