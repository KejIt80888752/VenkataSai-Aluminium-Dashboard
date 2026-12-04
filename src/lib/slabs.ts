/* ── How a slab is written on paper ────────────────────────────────────────
   Theirs, on 27-11: "Tax Slab representation I asked for like 9/6 in
   description."

   The trade writes a slab as its two halves — 9/9 for the eighteen, 6/6 for
   the twelve, 2.5/2.5 for the five — because that is how CGST and SGST
   collect it. The small figure beside the amount gives the whole; the
   description now carries the split, so the customer can read the bill
   without being handed a tax table.

   A register may hold either side of the same slab: an estimate is written
   at the half the CGST column takes, and a tax invoice at the whole it adds
   up to. Both are read through here, so 9 and 18 print the same split.    */

export const WHOLE_SLAB: Record<number, number> = { 2.5: 5, 6: 12, 9: 18, 14: 28 }

/** The slab as a bill has to charge it, whichever half it was written at. */
export const wholeOf = (gst: number) => WHOLE_SLAB[gst] ?? gst

/** 2.5 not 2.50, 9 not 9.0 — the way it is written by hand. */
const trim = (n: number) => String(+n.toFixed(2))

/** "GST 9/9", or "IGST 18%" where the sale crosses the state line. */
export function slabTag(gst: number, inter = false): string | null {
  const whole = wholeOf(gst)
  if (!whole || whole <= 0) return 'GST nil'
  if (inter) return `IGST ${trim(whole)}%`
  const half = trim(whole / 2)
  return `GST ${half}/${half}`
}

/* ── The slabs a document carries, and what each one holds ─────────────────
   Theirs, on 02-12: "remove GST slab per item, instead put tax slab here —
   9/9, 6/6", against the block of totals at the foot of a bill.

   Which is how a bill is read: a customer does not check twenty lines of
   small print, they look at the foot and see that eighteen was charged on
   this much and twelve on that much. So the rate comes off every line and
   is stated once, slab by slab, in their own notation.

   Taken off the lines that print, so what is summarised is exactly what is
   on the paper.                                                           */
export interface SlabRow {
  whole: number
  /** "9/9", "6/6", "2.5/2.5" */
  tag: string
  taxable: number
  half: number
  tax: number
}

export function slabSummary(
  lines: { amount: number; gst: number }[],
): SlabRow[] {
  const by = new Map<number, number>()
  for (const l of lines) {
    if (!l.amount) continue
    const whole = wholeOf(l.gst)
    by.set(whole, +((by.get(whole) ?? 0) + l.amount).toFixed(2))
  }
  return [...by.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([whole, taxable]) => {
      const half = +(whole / 2).toFixed(2)
      return {
        whole, taxable, half,
        tag: `${+half.toFixed(2)}/${+half.toFixed(2)}`,
        tax: +(taxable * whole / 100).toFixed(2),
      }
    })
}

/* ── The rates a head takes on this document ───────────────────────────────
   Theirs, on 03-12, which settles what 9/6 meant all along:

     "SGST / CGST / IGST should be there only. If there are other slabs it
      should mention. Like 18/12 — 9/6, 9/6"

   The document carries 18 and 12. CGST takes nine of the one and six of the
   other, and so does SGST, so each row is labelled 9/6: not one rate over
   another, but every rate that head is taking on this paper. One slab and
   the row reads CGST 9, which is the whole of what there is to say.      */
export const halvesOf = (rows: SlabRow[]) =>
  rows.map(r => +r.half.toFixed(2)).join('/')

export const wholesOf = (rows: SlabRow[]) =>
  rows.map(r => +r.whole.toFixed(2)).join('/')
