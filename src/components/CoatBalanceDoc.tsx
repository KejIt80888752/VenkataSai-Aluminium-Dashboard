/* ── The balance list, on paper ────────────────────────────────────────────
   Theirs, on 25-12-2026:

     "Balance list pdf required. Alignment required. Weight also required for
      balance material."
     "Create an option to print DC of balance list."

   Three things, and the second is the one that decides the shape of this
   sheet. A balance list is read by adding a column of figures down by eye at
   a coater's gate, so every number sits right-aligned on its own column with
   a rule under it, and the kilogram columns carry two decimals whether or not
   the figure needs them. Nothing is centred and nothing wraps.

   The weight against a balance is not weight out less weight back. Material
   comes back heavier than it went — that is the powder on it — so that
   subtraction reads as a shortage on a load that has actually closed. It is
   the pieces still out at the weight they went out at, uncoated, which is
   what is standing in the yard.                                           */

import { createPortal } from 'react-dom'
import { Printer, X } from 'lucide-react'
import type { PartyBalance, DcBalance } from '@/lib/coatbalance'
import { expandCode } from '@/data/partycodes'
import { COMPANY } from '@/data/company'
import { fmtDate } from '@/lib/utils'

const pct = (n: number | null) => n === null ? '—' : `${n > 0 ? '+' : ''}${n}%`
const kg2 = (n: number) => n ? n.toFixed(2) : '—'

export default function CoatBalanceDoc({ byParty, byDc, onClose }: {
  byParty: PartyBalance[]
  byDc: DcBalance[]
  onClose: () => void
}) {
  const today = new Date().toISOString().slice(0, 10)
  const totalNos = byParty.reduce((s, p) => s + p.pendingNos, 0)
  const totalKg = +byParty.reduce((s, p) => s + p.pendingKg, 0).toFixed(2)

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
              Coating Balance List
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">Material still lying with the coater</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 py-3 border-b border-slate-300">
          <div className="space-y-0.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">Balance as on</p>
            <p className="font-semibold text-slate-900">{fmtDate(today)}</p>
            <p className="text-slate-600">
              {byParty.length} {byParty.length === 1 ? 'coater' : 'coaters'} ·{' '}
              {byDc.length} loading {byDc.length === 1 ? 'challan' : 'challans'}
            </p>
          </div>
          <div className="text-right space-y-0.5">
            <Meta k="Balance pieces" v={`${totalNos} nos`} bold />
            <Meta k="Balance weight" v={`${totalKg.toFixed(2)} kgs`} bold />
            <Meta k="Basis" v="uncoated, as despatched" />
          </div>
        </div>

        {/* ── Product by product, coater by coater ───────────────────── */}
        {byParty.map(p => (
          <div key={p.party} className="mt-4 break-inside-avoid">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1.5">
              {expandCode(p.party) || p.party}
              <span className="font-normal normal-case text-slate-500">
                {' '}· {p.party} · {p.loadedDcs} loaded, {p.receivedDcs} received
              </span>
            </p>

            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-100">
                  {[
                    { h: 'SL', n: false }, { h: 'CODE', n: false }, { h: 'PRODUCT NAME', n: false },
                    { h: 'SENT NOS', n: true }, { h: 'RECD NOS', n: true },
                    { h: 'BALANCE NOS', n: true }, { h: 'BALANCE KGS', n: true },
                    { h: 'CAME BACK AS', n: false },
                  ].map(c => (
                    <th key={c.h}
                      className={`border border-slate-300 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-600 ${c.n ? 'text-right' : 'text-left'}`}>
                      {c.h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.pending.map((r, i) => (
                  <tr key={r.key}>
                    <td className="border border-slate-300 px-2 py-1.5 pr-4">{i + 1}</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono text-[11px] whitespace-nowrap">{r.code}</td>
                    <td className="border border-slate-300 px-2 py-1.5 font-medium text-slate-900">{r.name}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{r.sentNos}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{r.recvNos || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums font-semibold">{r.pendingNos}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{kg2(r.pendingKg)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-[10.5px] text-slate-600">
                      {r.colours.join(', ') || '—'}
                    </td>
                  </tr>
                ))}
                {p.pending.length === 0 && (
                  <tr><td className="border border-slate-300 px-2 py-2.5 text-slate-500" colSpan={8}>
                    Everything loaded to {expandCode(p.party) || p.party} has come back.
                  </td></tr>
                )}
                <tr className="bg-slate-50 font-semibold">
                  <td className="border border-slate-300 px-2 py-1.5" colSpan={3}>
                    Total — {expandCode(p.party) || p.party}
                  </td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{p.sentNos}</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{p.backNos}</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{p.pendingNos}</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{p.pendingKg.toFixed(2)}</td>
                  <td className="border border-slate-300 px-2 py-1.5 text-[10.5px] text-slate-500">
                    out {p.sentKg.toFixed(2)} kgs, back {p.backKg.toFixed(2)} kgs ({pct(p.kgPct)})
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        ))}

        {byParty.length === 0 && (
          <p className="mt-4 text-slate-500">No coating challan has been written, so nothing is out.</p>
        )}

        {/* ── Challan by challan ─────────────────────────────────────── */}
        {byDc.length > 0 && (
          <div className="mt-6 break-inside-avoid">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-700 mb-1.5">
              Challan by challan
            </p>
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-100">
                  {[
                    { h: 'LOADED DC', n: false }, { h: 'DATE', n: false }, { h: 'COATER', n: false },
                    { h: 'OUT NOS', n: true }, { h: 'OUT KGS', n: true },
                    { h: 'BACK NOS', n: true }, { h: 'BACK KGS', n: true },
                    { h: 'BALANCE NOS', n: true }, { h: 'BALANCE KGS', n: true },
                    { h: 'RECEIVED ON', n: false },
                  ].map(c => (
                    <th key={c.h}
                      className={`border border-slate-300 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-600 ${c.n ? 'text-right' : 'text-left'}`}>
                      {c.h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {byDc.map(b => (
                  <tr key={b.dc.id}>
                    <td className="border border-slate-300 px-2 py-1.5 font-semibold whitespace-nowrap">{b.dc.no}</td>
                    <td className="border border-slate-300 px-2 py-1.5 whitespace-nowrap tabular-nums">{fmtDate(b.dc.date)}</td>
                    <td className="border border-slate-300 px-2 py-1.5">{b.dc.party}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{b.sentNos || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{kg2(b.sentKg)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{b.backNos || '—'}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{kg2(b.backKg)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums font-semibold">
                      {b.sentNos === 0 ? '—' : b.pendingNos || 'closed'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{kg2(b.pendingKg)}</td>
                    <td className="border border-slate-300 px-2 py-1.5 text-[10.5px] text-slate-600">
                      {b.returns.length ? b.returns.map(r => `${r.no} · ${fmtDate(r.date)}`).join(', ') : 'nothing back yet'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="mt-3 text-[10.5px] text-slate-600 leading-relaxed">
          The balance weight is the pieces still out at the weight they went out at — uncoated, as despatched.
          It is not weight out less weight back: material comes back heavier than it went, which is the powder
          on it, so that subtraction would read as a shortage on a load that has closed. TBC is counted as its
          three sections — door top, door bottom and door centre — each under its own code.
        </p>

        <div className="mt-8 grid grid-cols-3 gap-4 text-[10px] text-slate-500">
          <div className="pt-10 border-t border-slate-400">Checked by</div>
          <div className="pt-10 border-t border-slate-400 text-center">Coater's signature</div>
          <div className="pt-10 border-t border-slate-400 text-right">For {COMPANY.name}</div>
        </div>

        <p className="text-center text-[9px] text-slate-400 mt-4 pt-2 border-t border-slate-200">
          Coating balance list · read off the coating book · {COMPANY.website}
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
