/* ── Sent and received, product by product, on paper ───────────────────────
   Theirs, on 25-12-2026: "Create an option to print DC of balance list and
   print DC of Sent and received, product by product."

   This is the sheet taken to the coater when a load is argued. It is not a
   challan — nothing on it goes with a lorry — so it carries no QR and no
   "sent by" line. What it carries is the figure each side is arguing about:
   what went out under each code, what came back under it, and the difference
   in both pieces and kilograms.

   Every number is right-aligned on its own column, which is the other half of
   what they asked for. A column of figures that does not line up cannot be
   added down by eye, and that is how this sheet is read.                   */

import { createPortal } from 'react-dom'
import { Printer, X } from 'lucide-react'
import type { ReconRow, ReconTotals } from '@/data/coatrecon'
import { expandCode } from '@/data/partycodes'
import { COMPANY } from '@/data/company'
import { fmtDate } from '@/lib/utils'

const pct = (n: number | null) => n === null ? '—' : `${n > 0 ? '+' : ''}${n}%`
const nz = (n: number) => n ? String(n) : '—'

export default function CoatReconDoc({ rows, totals, coater, onClose }: {
  rows: ReconRow[]
  totals: ReconTotals
  /** the coater this sheet is about, or '' for every coater */
  coater: string
  onClose: () => void
}) {
  const today = new Date().toISOString().slice(0, 10)
  const shared = rows.some(r => r.sharedWeighment)

  return createPortal(
    <div className="print-modal-overlay fixed inset-0 z-[60] bg-black/50 overflow-y-auto p-4" onClick={onClose}>
      <div className="max-w-[900px] mx-auto flex justify-end gap-2 mb-3 print:hidden" onClick={e => e.stopPropagation()}>
        <button onClick={() => window.print()} className="btn"><Printer size={14} /> Print / Save PDF</button>
        <button onClick={onClose} className="btn-outline !bg-white"><X size={14} /> Close</button>
      </div>

      <div id="doc-print-area" onClick={e => e.stopPropagation()}
        className="max-w-[900px] mx-auto bg-white text-slate-800 p-8 shadow-2xl text-[12px] leading-snug">

        <div className="flex justify-between items-start border-b-2 border-slate-800 pb-3">
          <div>
            <h1 className="text-[19px] font-bold tracking-wide text-slate-900">{COMPANY.name}</h1>
            <p className="mt-1 text-[11px] text-slate-600 max-w-sm leading-relaxed">
              {COMPANY.address.line1}, {COMPANY.address.line2}<br />
              {COMPANY.address.line3}, {COMPANY.address.state} – {COMPANY.address.pin}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[14px] font-bold uppercase tracking-wider text-slate-900">
              Coating Job Work Reconciliation
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">Sent and received — product by product</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 py-3 border-b border-slate-300">
          <div className="space-y-0.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Coater</p>
            <p className="font-semibold text-slate-900">
              {coater ? (expandCode(coater) || coater) : 'All coaters'}
            </p>
            {coater && <p className="text-slate-600">{coater}</p>}
          </div>
          <div className="text-right space-y-0.5">
            <Meta k="Printed" v={fmtDate(today)} bold />
            <Meta k="Products moved" v={String(rows.length)} />
            <Meta k="Still at coater" v={`${totals.pendingNos} nos`} />
          </div>
        </div>

        <table className="w-full mt-3 border-collapse">
          <thead>
            <tr className="bg-slate-100">
              {[
                { h: 'SL', n: false }, { h: 'CODE', n: false }, { h: 'PRODUCT NAME', n: false },
                { h: 'SENT NOS', n: true }, { h: 'SENT KGS', n: true },
                { h: 'RECD NOS', n: true }, { h: 'RECD KGS', n: true },
                { h: 'BALANCE NOS', n: true }, { h: 'WT %', n: true },
              ].map(c => (
                <th key={c.h}
                  className={`border border-slate-300 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-600 ${c.n ? 'text-right' : 'text-left'}`}>
                  {c.h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key}>
                <td className="border border-slate-300 px-2 py-1.5 pr-4">{i + 1}</td>
                <td className="border border-slate-300 px-2 py-1.5 font-mono text-[11px] whitespace-nowrap">
                  {r.code}{r.sharedWeighment && <span className="text-slate-500"> *</span>}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 font-medium text-slate-900">{r.name}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{nz(r.sentNos)}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                  {r.sentKg ? r.sentKg.toFixed(2) : '—'}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{nz(r.recvNos)}</td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                  {r.recvKg ? r.recvKg.toFixed(2) : '—'}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums font-semibold">
                  {r.pendingNos ? r.pendingNos : r.extraNos ? `+${r.extraNos}` : 'closed'}
                </td>
                <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{pct(r.kgPct)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td className="border border-slate-300 px-2 py-3 text-slate-500" colSpan={9}>
                No coating challan written yet, so there is nothing to reconcile.
              </td></tr>
            )}
            <tr className="bg-slate-50 font-semibold">
              <td className="border border-slate-300 px-2 py-1.5" colSpan={3}>Total</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{totals.sentNos}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{totals.sentKg.toFixed(2)}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{totals.recvNos}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{totals.recvKg.toFixed(2)}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{totals.pendingNos}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{pct(totals.kgPct)}</td>
            </tr>
          </tbody>
        </table>

        <p className="mt-2 text-[11px] text-slate-700">
          Weight back against weight out: <b>{pct(totals.kgPct)}</b> across {rows.length}{' '}
          {rows.length === 1 ? 'product' : 'products'} — {(totals.recvKg - totals.sentKg).toFixed(2)} kg,
          which is the powder on the metal. TBC is counted as its three sections: door top, door bottom and
          door centre, each under its own code.
        </p>

        {shared && (
          <p className="mt-1.5 text-[10px] text-slate-500 leading-relaxed">
            * Part of this row's weight comes out of a weighment shared with the row above it on the sheet,
            divided across the rows it covers by piece count. The percentage beside those rows is indicative.
          </p>
        )}

        <div className="mt-8 grid grid-cols-3 gap-4 text-[10px] text-slate-500">
          <div className="pt-10 border-t border-slate-400">Checked by</div>
          <div className="pt-10 border-t border-slate-400 text-center">Coater's signature</div>
          <div className="pt-10 border-t border-slate-400 text-right">For {COMPANY.name}</div>
        </div>

        <p className="text-center text-[9px] text-slate-400 mt-4 pt-2 border-t border-slate-200">
          Aluminium coating job work reconciliation · read off the coating book · {COMPANY.website}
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
