"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

/** Renders a Lightning invoice as a QR (uppercased: denser alphanumeric QR mode). */
export function InvoiceQr({ bolt11 }: { bolt11: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(`lightning:${bolt11}`.toUpperCase(), { margin: 1, width: 560, errorCorrectionLevel: "M" })
      .then((url) => active && setSrc(url))
      .catch(() => active && setSrc(null));
    return () => {
      active = false;
    };
  }, [bolt11]);

  return (
    <div className="mx-auto aspect-square w-full max-w-[280px] rounded-2xl bg-white p-3">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- data URL, nothing to optimise
        <img src={src} alt="QR code of the Lightning invoice" className="size-full" />
      ) : (
        <div className="size-full animate-pulse rounded-xl bg-neutral-200" aria-hidden="true" />
      )}
    </div>
  );
}
