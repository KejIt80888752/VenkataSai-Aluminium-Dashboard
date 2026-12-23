/* ── The coating challan, printed, with its own QR ─────────────────────────
   Theirs, on 23-12-2026: "We shall go parallelly to coating book and QR code."

   This is the sheet that goes with the lorry. It prints through the browser's
   own print, the same way the invoice, the quotation and the purchase DC
   already do, so one habit covers all of them.

   The QR in the corner is the whole point of it. A challan sits in a coater's
   yard for a fortnight; when it comes back somebody has to find what it was
   against, and that is a man turning pages. Point a phone at the square and
   the book opens on this challan — what went on it, what has come back, and
   what is still standing out there.                                       */

import { createPortal } from 'react-dom'
import { Printer, X } from 'lucide-react'
import Qr from '@/components/Qr'
import { dcScanUrl } from '@/lib/qr'
import { colourLabel, type BookLine } from '@/lib/coatbook-store'
import { dcLabel, type CoatDc } from '@/lib/coatdc'
import type { DcBalance } from '@/lib/coatbalance'
import { expandCode } from '@/data/partycodes'
import { COMPANY } from '@/data/company'
import { fmtDate } from '@/lib/utils'

export default function CoatDcDoc({ dc, lines, bal, onClose }: {
  dc: CoatDc
  lines: BookLine[]
  /** the balance on the load this sheet belongs to, where there is one */
  bal?: DcBalance
  onClose: () => void
}) {
  const loaded = dc.kind === 'loaded'
  const nos = lines.reduce((s, l) => s + l.nos, 0)
  const weight = +lines.reduce((s, l) => s + (l.kg ?? 0), 0).toFixed(3)

  /* A challan printed on the day it is written has nothing back against it
     yet, and a balance block reading "0 back" on a fresh sheet is noise the
     coater will argue with. It prints only once something has returned. */
  const showBalance = !!bal && bal.backNos > 0

  return createPortal(
    <div className="print-modal-overlay fixed inset-0 z-[60] bg-black/50 overflow-y-auto p-4" onClick={onClose}>
      <div className="max-w-[820px] mx-auto flex justify-end gap-2 mb-3 print:hidden" onClick={e => e.stopPropagation()}>
        <button onClick={() => window.print()} className="btn"><Printer size={14} /> Print / Save PDF</button>
        <button onClick={onClose} className="btn-outline !bg-white"><X size={14} /> Close</button>
      </div>

      <div id="doc-print-area" onClick={e => e.stopPropagation()}
        className="max-w-[820px] mx-auto bg-white text-slate-800 p-8 shadow-2xl text-[12px] leading-snug">

        <div className="flex justify-between items-start border-b-2 border-slate-800 pb-3">
          <div>
            <h1 className="text-[19px] font-bold tracking-wide text-slate-900">{COMPANY.name}</h1>
            <p className="mt-1 text-[11px] text-slate-600 max-w-sm leading-relaxed">
              {COMPANY.address.line1}, {COMPANY.address.line2}<br />
              {COMPANY.address.line3}, {COMPANY.address.state} – {COMPANY.address.pin}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[15px] font-bold uppercase tracking-wider text-slate-900">
              {loaded ? 'Coating Delivery Challan' : 'Coating Receipt Challan'}
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">
              {loaded ? 'Material sent out for powder coating' : 'Material received back after coating'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 py-3 border-b border-slate-300">
          <div className="space-y-0.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              {loaded ? 'Sent To' : 'Received From'}
            </p>
            <p className="font-semibold text-slate-900">{expandCode(dc.party) || dc.party || '—'}</p>
            <p className="text-slate-600">
              {loaded ? 'Out from' : 'Back to'}: {dc.place || '—'}
            </p>
          </div>
          <div className="text-right space-y-0.5">
            <Meta k={loaded ? 'DC No.' : 'Receipt No.'} v={dc.no || '—'} bold />
            <Meta k="Date" v={fmtDate(dc.date)} />
            <Meta k="Coater" v={dc.party || '—'} />
            {!loaded && bal && <Meta k="Against DC" v={bal.dc.no || '—'} />}
          </div>
        </div>

        <table className="w-full mt-3 border-collapse">
          <thead>
            <tr className="bg-slate-100">
              {['SL', 'CODE', 'PRODUCT NAME', 'COLOUR', 'QTY (NOS)', 'WEIGHT (KGS)'].map((h, i) => (
                <th key={h}
                  className={`border border-slate-300 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-600 ${i >= 4 ? 'text-right' : 'text-left'}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.id}>
                <td className="border border-slate-300 px-2 py-1.5 pr-4">{i + 1}</td>
                <td className="border border-slate-300 px-2 py-1.5 font-mono text-[11px]">{l.code || '—'}</td>
                <td className="border border-slate-300 px-2 py-1.5 font-medium text-slate-900">{l.name || '—'}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                  {l.colour ? colourLabel(l.colour) : '—'}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{l.nos}</td>
                {/* A blank weight is their own shorthand for a row that went on
                    the scale with the one above it, and it prints as that. */}
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                  {l.kg === null ? <span className="text-slate-400">weighed above</span> : l.kg}
                </td>
              </tr>
            ))}
            {lines.length === 0 && (
              <tr><td className="border border-slate-300 px-2 py-3 text-slate-500" colSpan={6}>
                No lines on this challan.
              </td></tr>
            )}
            <tr className="bg-slate-50 font-semibold">
              <td className="border border-slate-300 px-2 py-1.5" colSpan={4}>Total</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{nos}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{weight.toFixed(3)}</td>
            </tr>
          </tbody>
        </table>

        {showBalance && (
          <p className="mt-2 text-[11px] text-slate-700">
            Against {dcLabel(bal!.dc)}: <b>{bal!.sentNos} nos</b> out, <b>{bal!.backNos} nos</b> back,{' '}
            <b>{bal!.pendingNos} nos</b> still at {expandCode(bal!.dc.party) || bal!.dc.party}
            {bal!.pendingNos === 0 ? ' — this load is closed.' : '.'}
          </p>
        )}

        {dc.note && <p className="mt-2 text-[11px] text-slate-600">{dc.note}</p>}

        {/* ── The square, and the signatures ───────────────────────────── */}
        <div className="mt-6 pt-3 border-t border-slate-300 flex items-start justify-between gap-6">
          <div className="flex items-start gap-3 shrink-0">
            <Qr value={dcScanUrl(dc.id)} px={92} light title={dcScanUrl(dc.id)} />
            <div className="text-[9.5px] text-slate-500 leading-relaxed max-w-[9rem] pt-1">
              <p className="font-semibold text-slate-700 text-[10px]">Scan this challan</p>
              <p className="mt-0.5">
                Opens {dcLabel(dc)} in the coating book — what went on it, what has come back,
                and what is still out.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 text-[10px] text-slate-500 grow">
            <div className="pt-10 border-t border-slate-400 mt-6">
              {loaded ? 'Sent by' : 'Received by'}
            </div>
            <div className="pt-10 border-t border-slate-400 mt-6">Checked by</div>
            <div className="pt-10 border-t border-slate-400 mt-6 text-right">For {COMPANY.name}</div>
          </div>
        </div>

        <p className="text-center text-[9px] text-slate-400 mt-4 pt-2 border-t border-slate-200">
          Computer-generated coating challan · {COMPANY.website}
        </p>
      </div>
    </div>,
    document.getElementById('print-root')!,
  )
}

const Meta = ({ k, v, bold }: { k: string; v: string; bold?: boolean }) => (
  <p className="text-[11px]">
    <span className="text-slate-500">{k}: </span>
    <span className={bold ? 'font-bold text-slate-900' : 'font-medium text-slate-800'}>{v}</span>
  </p>
)
