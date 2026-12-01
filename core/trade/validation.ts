/** Ugandan mobile number: 07XXXXXXXX, 2567XXXXXXXX or +2567XXXXXXXX (spaces allowed). */
const UG_MSISDN = /^(?:\+?256|0)7\d{8}$/;

/** Lightning address (LUD-16): name@domain.tld */
const LIGHTNING_ADDRESS = /^[a-z0-9._-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

/** name@localhost[:port]: a local LNURL test server (regtest only; the server decides if it is allowed). */
const LOCAL_LIGHTNING_ADDRESS = /^[a-z0-9._-]+@(localhost|127\.0\.0\.1)(:\d+)?$/i;

export const stripSpaces = (value: string) => value.replace(/\s+/g, "");

export const isUgandanMsisdn = (value: string) => UG_MSISDN.test(stripSpaces(value));

export const isLightningAddress = (value: string) => LIGHTNING_ADDRESS.test(value.trim());

export const isLocalLightningAddress = (value: string) => LOCAL_LIGHTNING_ADDRESS.test(value.trim());
