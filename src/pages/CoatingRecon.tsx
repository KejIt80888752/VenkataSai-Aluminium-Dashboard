import { useState, useMemo } from 'react'
import {
  Scale, RefreshCw, Percent, Clock, Boxes, PackageCheck, Layers, Printer, CircleCheck,
} from 'lucide-react'
import { PageHead, Stat, ExportBtn, TableCard, Select, Empty } from '@/components/ui'
import { useCoatBook } from '@/lib/coatbook-store'
import { useCoatDcs, coatersOn, PAPER_LOADED, PAPER_RECEIVED } from '@/lib/coatdc'
import { reconcile, reconTotals, tbcPartsAt } from '@/data/coatrecon'
import { isTbc, TBC_PARTS } from '@/data/coatbook'
import { PARTY_CODES, expandCode } from '@/data/partycodes'
import { kg as kgFmt, csvDownload, cn } from '@/lib/utils'
import CoatReconDoc from '@/components/CoatReconDoc'

/* ── Aluminium coating job work reconciliation ─────────────────────────────
   Theirs, on 25-12-2026:

     "Coating Recon not working."
     "Rename to ALUMINIUM COATING JOB WORK RECONCILIATION DASHBOARD. Sent and
      Received, Product by Product, and move to Coating Recon."

   They were right about the first of those, and it was not a bug. This page
   was reading COATING_JOBS out of the old demo data — two coaters called
   PCU1 and PCU2 that do not exist, at a unit in Peenya they have never sent
   anything to. It had no connection to the coating book at all, so when they
   cleared the demo figures out it went to zeros and stayed there.

   It reads the book now. Every figure on this page comes off the challans in
   the coating book, which means it moves the moment a line is typed there and
   there is only one set of numbers in the business.

   The product-by-product table they asked to be moved here is the one that
   was sitting at the foot of the coating book. It belongs here: the book is
   for writing a challan, this page is for arguing one.                     */

const pct = (n: number | null) => n === null ? '—' : `${n > 0 ? '+' : ''}${n}%`
const pctTone = (n: number | null) =>
  n === null ? 'var(--text-4)' : Math.abs(n) <= 8 ? 'var(--green)' : 'var(--amber, #f59e0b)'

const dmy = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return d && m && y ? `${d}-${m}-${y.slice(2)}` : iso
}

export default function CoatingRecon() {
  const [coater, setCoater] = useState('All Coaters')
  const [printing, setPrinting] = useState(false)

  const book = useCoatBook()
  const dcs = useCoatDcs()

  const coaters = useMemo(
    () => coatersOn(dcs.all, PARTY_CODES.filter(p => p.kind === 'coater').map(p => p.code)),
    [dcs.all],
  )

  /* Which coater a line travelled to. A line written before the book knew
     about challans carries their paper challan, which went to PC1. */
  const partyOf = useMemo(() => {
    const m = new Map<string, string>()
    for (const d of dcs.all) m.set(d.id, d.party)
    m.set(PAPER_LOADED, m.get(PAPER_LOADED) ?? 'PC1')
    m.set(PAPER_RECEIVED, m.get(PAPER_RECEIVED) ?? 'PC1')
    return m
  }, [dcs.all])

  const mine = (sheet: 'loaded' | 'received') => book.lines.filter(l =>
    l.sheet === sheet
    && (coater === 'All Coaters' || partyOf.get(l.dc) === coater))

  const loadedLines = useMemo(() => mine('loaded'), [book.lines, partyOf, coater])
  const receivedLines = useMemo(() => mine('received'), [book.lines, partyOf, coater])

  /* ── Sent against received, product by product ──────────────────────────
     TBC is grouped on the way in: a TBC line of one is a door top, a door
     bottom and a door centre, so it is counted as all three rather than as
     one thing the master has never heard of. See src/data/coatrecon.ts. */
  const rows = useMemo(() => reconcile(loadedLines, receivedLines), [loadedLines, receivedLines])
  const rt = useMemo(() => reconTotals(rows, receivedLines), [rows, receivedLines])

  const moved = rows.filter(r => r.sentNos > 0 || r.recvNos > 0)
  const pending = rows.filter(r => r.pendingNos > 0)
  const outside = rows.filter(r => r.kgPct !== null && Math.abs(r.kgPct) > 8)

  /* ── TBC, named in all three codes ──────────────────────────────────────
     Theirs: "therefore all 3 codes should be mentioned." The lengths come
     off the lines themselves rather than being assumed, so a TBC written at
     8' names the three parts at 8' where the master carries them. */
  const tbcLengths = useMemo(() => {
    const feet = new Set<number>()
    for (const l of [...loadedLines, ...receivedLines]) {
      if (isTbc(l)) feet.add(+(l.name.match(/(\d+)\s*['’]/)?.[1] ?? 0))
    }
    return [...feet].sort((a, b) => a - b)
  }, [loadedLines, receivedLines])

  const tbcSeen = useMemo(
    () => [...loadedLines, ...receivedLines].filter(isTbc).reduce((s, l) => s + l.nos, 0),
    [loadedLines, receivedLines],
  )

  const exportCsv = () => csvDownload('vsa-coating-job-work-reconciliation.csv', [
    ['ALUMINIUM COATING JOB WORK RECONCILIATION DASHBOARD'],
    [coater === 'All Coaters' ? 'All coaters' : expandCode(coater), dmy(new Date().toISOString().slice(0, 10))],
    [],
    ['Sent and received — product by product'],
    ['Code', 'Product', 'Sent nos', 'Sent kg', 'Received nos', 'Received kg',
      'Balance nos', 'Extra nos', 'Weight %', 'Came back as', 'Shared weighment'],
    ...moved.map(r => [r.code, r.name, r.sentNos, r.sentKg, r.recvNos, r.recvKg,
      r.pendingNos, r.extraNos, r.kgPct ?? '', r.colours.join(', '), r.sharedWeighment ? 'Yes' : '']),
    ['Total', '', rt.sentNos, rt.sentKg, rt.recvNos, rt.recvKg, rt.pendingNos, '', rt.kgPct ?? ''],
    [],
    ['TBC — grouped as its three sections'],
    ['Part', 'Code', 'Product', 'Kg per piece'],
    ...tbcLengths.flatMap(ft => tbcPartsAt(ft).map(p => [p.part, p.code, p.name, p.kgPerPiece ?? ''])),
  ])

  return (
    <div>
      <PageHead
        title="Aluminium Coating Job Work Reconciliation Dashboard"
        sub="Every figure read off the coating book — sent against received, product by product, with TBC counted as its three sections">
        <Select value={coater} onChange={setCoater} options={['All Coaters', ...coaters]} />
        <button className="btn-outline" onClick={() => setPrinting(true)}>
          <Printer size={14} /> Print
        </button>
        <ExportBtn onClick={exportCsv} />
      </PageHead>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <Stat label="Sent to the Coater" value={`${rt.sentNos} nos`} icon={Boxes} tone="brand"
          sub={`${kgFmt(rt.sentKg)} on ${dcs.loaded.length} ${dcs.loaded.length === 1 ? 'challan' : 'challans'}`} />
        <Stat label="Came Back Coated" value={`${rt.recvNos} nos`} icon={PackageCheck} tone="sky"
          sub={`${kgFmt(rt.recvKg)} on ${dcs.received.length} ${dcs.received.length === 1 ? 'challan' : 'challans'}`} />
        <Stat label="Weight Gain" value={pct(rt.kgPct)} icon={Percent}
          tone={rt.kgPct !== null && Math.abs(rt.kgPct) <= 8 ? 'green' : 'amber'}
          sub={`${(rt.recvKg - rt.sentKg).toFixed(2)} kg of powder on the metal`} />
        <Stat label="Still at the Coater" value={`${rt.pendingNos} nos`} icon={Clock}
          tone={rt.pendingNos ? 'red' : 'green'}
          sub={rt.pendingNos ? `across ${rt.pendingLines} products` : 'everything has come back'} />
      </div>

      {/* ── TBC, grouped ───────────────────────────────────────────────── */}
      {tbcSeen > 0 && (
        <div className="card mb-5">
          <p className="section-title text-base mb-1 flex items-center gap-2">
            <Layers size={15} className="text-brand" />
            TBC is {TBC_PARTS.length} sections — all three codes are counted
          </p>
          <p className="section-sub mb-3 max-w-4xl">
            {TBC_PARTS.join(', ')}. The three go to the coater under their own codes and come back clubbed
            under one name, so counted as written the three parts read as still at the coater and the TBC
            reads as stock that came back without going out. {tbcSeen} TBC{' '}
            {tbcSeen === 1 ? 'entry is' : 'entries are'} counted as {tbcSeen * TBC_PARTS.length} pieces below,
            and the weight is split the way your own opening sheet weighs the parts — not into equal thirds.
          </p>
          {tbcLengths.map(ft => (
            <div key={ft} className="mb-2 last:mb-0">
              {tbcLengths.length > 1 && (
                <p className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-3)' }}>
                  TBC {ft ? `${ft}'` : '— no length written'}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {tbcPartsAt(ft).map(p => (
                  <div key={p.part} className="rounded-lg px-3 py-2 min-w-[11rem]"
                    style={{ background: 'var(--bg-card2)', border: '1px solid var(--border-2)' }}>
                    <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-4)' }}>
                      {p.part}
                    </p>
                    <p className="font-mono text-xs font-semibold" style={{ color: 'var(--text-1)' }}>{p.code}</p>
                    <p className="text-[11px]" style={{ color: 'var(--text-3)' }}>{p.name}</p>
                    <p className="text-[10.5px] tabular-nums" style={{ color: 'var(--text-4)' }}>
                      {p.kgPerPiece !== null ? `${p.kgPerPiece} kg a piece` : 'weight not on your sheet yet'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <p className="text-[11px] mt-3" style={{ color: 'var(--text-4)' }}>
            TBC is cut into other lengths as well. Write the length on the line — TBC 8' — and the three parts
            are picked at that length wherever the product master carries them.
          </p>
        </div>
      )}

      {/* ── Sent and received, product by product ─────────────────────── */}
      <div className="card mb-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <p className="section-title text-base">Sent and Received — Product by Product</p>
            <p className="section-sub">
              Matched on the product, never on the printed name — a section leaves W/O and comes back Ivory,
              so the names never agree. {coater === 'All Coaters' ? 'All coaters.' : expandCode(coater) + '.'}
            </p>
          </div>
          {pending.length > 0 && (
            <span className="badge-red shrink-0">{rt.pendingNos} nos still out</span>
          )}
        </div>

        {moved.length === 0 ? (
          <Empty msg="No coating challan written yet, so there is nothing to reconcile" />
        ) : (
          <TableCard maxH="34rem">
            <thead>
              <tr>
                <th>Code</th><th>Product</th>
                <th className="num">Sent nos</th><th className="num">Sent kg</th>
                <th className="num">Back nos</th><th className="num">Back kg</th>
                <th className="num">Balance</th><th className="num">Weight %</th>
                <th>Came back as</th>
              </tr>
            </thead>
            <tbody>
              {moved.map(r => (
                <tr key={r.key}>
                  <td className="font-mono text-xs whitespace-nowrap" style={{ color: 'var(--text-1)' }}>
                    {r.code}
                    {r.sharedWeighment && (
                      <span title="Part of this row's weight comes out of a weighment shared with the row above it, so the percentage beside it is indicative"
                        className="ml-1" style={{ color: 'var(--amber, #f59e0b)' }}>*</span>
                    )}
                  </td>
                  <td className="text-xs max-w-[16rem] truncate" title={r.name}>{r.name}</td>
                  <td className="num tabular-nums text-xs">{r.sentNos || '—'}</td>
                  <td className="num tabular-nums text-xs">{r.sentKg || '—'}</td>
                  <td className="num tabular-nums text-xs">{r.recvNos || '—'}</td>
                  <td className="num tabular-nums text-xs">{r.recvKg || '—'}</td>
                  <td className="num tabular-nums text-xs font-semibold"
                    style={{ color: r.pendingNos ? 'var(--red)' : 'var(--green)' }}>
                    {r.pendingNos ? r.pendingNos : r.extraNos ? `+${r.extraNos}` : 'closed'}
                  </td>
                  <td className="num tabular-nums text-xs font-medium" style={{ color: pctTone(r.kgPct) }}>
                    {pct(r.kgPct)}
                  </td>
                  <td className="text-[11px]" style={{ color: 'var(--text-4)' }}>{r.colours.join(', ') || '—'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ borderTop: '2px solid var(--border-2)' }}>
                <td colSpan={2} className="text-xs font-semibold" style={{ color: 'var(--text-1)' }}>
                  Total — {moved.length} {moved.length === 1 ? 'product' : 'products'}
                </td>
                <td className="num tabular-nums font-bold" style={{ color: 'var(--brand)' }}>{rt.sentNos}</td>
                <td className="num tabular-nums font-bold" style={{ color: 'var(--brand)' }}>{rt.sentKg}</td>
                <td className="num tabular-nums font-bold" style={{ color: 'var(--brand)' }}>{rt.recvNos}</td>
                <td className="num tabular-nums font-bold" style={{ color: 'var(--brand)' }}>{rt.recvKg}</td>
                <td className="num tabular-nums font-bold"
                  style={{ color: rt.pendingNos ? 'var(--red)' : 'var(--green)' }}>{rt.pendingNos}</td>
                <td className="num tabular-nums font-bold" style={{ color: pctTone(rt.kgPct) }}>{pct(rt.kgPct)}</td>
                <td />
              </tr>
            </tfoot>
          </TableCard>
        )}

        {rows.some(r => r.sharedWeighment) && (
          <p className="text-[11px] mt-3" style={{ color: 'var(--text-4)' }}>
            <b style={{ color: 'var(--amber, #f59e0b)' }}>*</b> Two or three colours of one section go on the
            scale together and the figure is written against the first of them. Those rows share that
            weighment, split across them by piece count — the only split the paper supports — so the
            percentage beside them is indicative and not a measurement.
          </p>
        )}
      </div>

      {/* ── What is still out ──────────────────────────────────────────── */}
      <div className="card" style={{ borderColor: pending.length ? 'var(--red)' : 'var(--green)' }}>
        <p className="section-title text-base mb-1 flex items-center gap-2">
          {pending.length
            ? <Clock size={15} style={{ color: 'var(--red)' }} />
            : <CircleCheck size={15} style={{ color: 'var(--green)' }} />}
          {pending.length
            ? `${rt.pendingNos} Pieces Still at the Coater`
            : 'Everything Sent Has Come Back'}
        </p>
        <p className="section-sub mb-4 max-w-4xl">
          {pending.length
            ? 'Product by product, with the shortfall named and the colours it has come back in so far.'
            : 'Every product loaded out has come back, counted on the product and not on the printed name.'}
        </p>

        {pending.length > 0 && (
          <div className="space-y-2 mb-4">
            {pending.map(r => (
              <div key={r.key} className="flex flex-wrap items-center justify-between gap-3 rounded-lg p-3"
                style={{ background: 'var(--bg-card2)', border: '1px solid var(--border-2)' }}>
                <div className="min-w-0">
                  <p className="text-sm" style={{ color: 'var(--text-1)' }}>
                    <span className="font-mono text-xs mr-2" style={{ color: 'var(--text-4)' }}>{r.code}</span>
                    <b>{r.name}</b>
                  </p>
                  <p className="text-[11.5px] mt-0.5" style={{ color: 'var(--text-4)' }}>
                    {r.sentNos} nos sent, {r.recvNos} back
                    {r.colours.length > 0 && ` · came back ${r.colours.join(', ')}`}
                  </p>
                </div>
                <span className="badge-red shrink-0">{r.pendingNos} nos pending</span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3"
          style={{ borderTop: '1px solid var(--border-2)' }}>
          {[
            { k: 'Pieces out', v: `${rt.sentNos} nos`, s: kgFmt(rt.sentKg) },
            { k: 'Pieces back', v: `${rt.recvNos} nos`, s: kgFmt(rt.recvKg) },
            { k: 'Pieces', v: pct(rt.nosPct), s: `${rt.recvNos - rt.sentNos} nos difference`, tone: rt.nosPct },
            { k: 'Outside 8%', v: String(outside.length), s: `of ${moved.length} products moved` },
          ].map(x => (
            <div key={x.k}>
              <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-4)' }}>{x.k}</p>
              <p className="text-base font-bold tabular-nums"
                style={{ color: x.tone !== undefined ? pctTone(x.tone) : 'var(--text-1)' }}>{x.v}</p>
              <p className="text-[11px]" style={{ color: 'var(--text-4)' }}>{x.s}</p>
            </div>
          ))}
        </div>
        <p className={cn('text-[11px] mt-3')} style={{ color: 'var(--text-4)' }}>
          <Scale size={11} className="inline mr-1 -mt-0.5" />
          Weight comes back heavier than it went out — that is the powder sitting on the metal. A product far
          outside {pct(rt.kgPct)} across the load is worth a question.
          <RefreshCw size={11} className="inline ml-2 mr-1 -mt-0.5" />
          Everything here is read off the coating book, so it moves the moment a challan line is entered.
        </p>
      </div>

      {printing && (
        <CoatReconDoc rows={moved} totals={rt}
          coater={coater === 'All Coaters' ? '' : coater}
          onClose={() => setPrinting(false)} />
      )}
    </div>
  )
}
