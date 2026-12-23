/* ── A QR that points back at the book ─────────────────────────────────────
   Theirs, on 23-12-2026: "We shall go parallelly to coating book and QR code."

   A challan is a piece of paper that leaves the shop. It goes with the lorry,
   it sits in the coater's yard for a fortnight, and when it comes back
   somebody has to find what it was against — which is a man turning pages.

   So every challan carries a QR of its own. Point a phone at it and the book
   opens on that challan: what went out on it, what has come back, and what is
   still standing in the yard. Nothing is typed and nothing is looked up.

   The code holds a link, not the figures. Figures printed into a QR are a
   photograph of the day it was printed — the balance moves every time a lorry
   comes back, and a code that says 19 pieces when 40 are out is worse than no
   code at all. The link always reads the book as it stands now.           */

import { useState, useEffect } from 'react'
import QRCode from 'qrcode'

/**
 * The full address of a page of this dashboard, fit to be printed.
 *
 * A QR is read by a camera that knows nothing of where it was printed, so the
 * link has to carry the site and the sub-folder with it. The hash is how this
 * dashboard routes, and it survives a static host that knows no routes.
 */
export function scanUrl(path: string): string {
  const base = import.meta.env.BASE_URL || '/'
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  return `${origin}${base}#${path.startsWith('/') ? path : `/${path}`}`
}

/** The link a coating challan's QR carries. */
export const dcScanUrl = (id: string) => scanUrl(`/scan/dc/${encodeURIComponent(id)}`)

/**
 * A UPI collection request, which any payment app on any phone reads.
 *
 * Not a link into this dashboard — a customer has no login here and never
 * will. This one opens their own payment app with our account, the amount and
 * the bill number already filled, so the money arrives tagged to the bill
 * instead of as an unnamed credit somebody has to match later.
 */
export function upiRequest(payee: string, vpa: string, amount: number, note: string): string {
  const q = [
    `pa=${vpa}`,
    `pn=${encodeURIComponent(payee)}`,
    amount > 0 ? `am=${amount.toFixed(2)}` : '',
    'cu=INR',
    note ? `tn=${encodeURIComponent(note)}` : '',
  ].filter(Boolean).join('&')
  return `upi://pay?${q}`
}

/**
 * The QR itself, as an SVG.
 *
 * SVG rather than a picture because it is printed as often as it is looked at,
 * and a picture scaled up to 25 mm on a laser printer is a smudge a scanner
 * argues with.
 *
 * Error correction at M — a quarter of the code can be lost and it still
 * reads, which is about what a challan collects in a coater's yard. Higher
 * than that makes the pattern denser for the same printed size, which is the
 * wrong trade on cheap paper.
 */
export function useQr(value: string, level: 'M' | 'Q' = 'M'): string {
  const [svg, setSvg] = useState('')

  useEffect(() => {
    if (!value) { setSvg(''); return }
    let live = true
    QRCode.toString(value, { type: 'svg', margin: 0, errorCorrectionLevel: level })
      .then(s => { if (live) setSvg(s) })
      .catch(() => { if (live) setSvg('') })
    return () => { live = false }
  }, [value, level])

  return svg
}
