/* ── What a scanned challan opens ──────────────────────────────────────────
   Point a phone at the QR on a coating challan and this is the page. It is
   written for a phone held in one hand in a yard, not for a desk: the number
   first, the balance second, the lines under it, and nothing else on the
   screen to get in the way.

   Deliberately read-only. A man standing at a lorry reading a challan is
   checking, not entering, and a stray thumb on a live field in a yard is how
   a book stops being trusted. Entry stays in the coating book, behind a
   proper screen.                                                          */

import { useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  FileText, Truck, PackageCheck, Scale, TriangleAlert, CircleCheck,
  ArrowLeft, BookOpen, Calendar, Building2,
} from 'lucide-react'
import { useCoatDcs, dcLabel } from '@/lib/coatdc'
import { useCoatBook, colourLabel } from '@/lib/coatbook-store'
import { balanceByDc } from '@/lib/coatbalance'
import { expandCode } from '@/data/partycodes'
import { COMPANY } from '@/data/company'
import { kg as kgFmt, fmtDate } from '@/lib/utils'

export default function ScanDc() {
  const { id = '' } = useParams()
  const dcs = useCoatDcs()
  const book = useCoatBook()

  const dc = dcs.byId.get(id)
  const lines = useMemo(() => book.onDc(id), [book.lines, id])

  const balances = useMemo(() => balanceByDc(dcs.all, book.lines), [dcs.all, book.lines])

  /* A loaded challan reads against itself. A received one reads against the
     load it answers, because "what is still out" is a question about the load
     and not about the return. */
  const loadId = dc?.kind === 'loaded' ? dc.id : dc?.against ?? ''
  const bal = balances.find(b => b.dc.id === loadId)
  const against = dc?.against ? dcs.byId.get(dc.against) : undefined

  const nos = lines.reduce((s, l) => s + l.nos, 0)
  const weight = +lines.reduce((s, l) => s + (l.kg ?? 0), 0).toFixed(2)

  if (!dc) return <NotFound id={id} />

  const loaded = dc.kind === 'loaded'
  const others = bal ? bal.returns.filter(r => r.id !== dc.id) : []

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-main)' }}>
      {/* ── The head ─────────────────────────────────────────────────── */}
      <div className="px-4 pt-5 pb-4 text-white bg-gradient-to-br from-brand-dark via-brand to-brand-light">
        <div className="max-w-3xl mx-auto">
          <p className="text-[11px] uppercase tracking-wider text-white/70">{COMPANY.short}</p>
          <div className="flex items-end justify-between gap-3 mt-1">
            <div>
              <p className="text-[12px] text-white/80 flex items-center gap-1.5">
                {loaded ? <Truck size={13} /> : <PackageCheck size={13} />}
                {loaded ? 'Loaded out to the coater' : 'Received back from the coater'}
              </p>
              <h1 className="font-display text-3xl font-bold tracking-wide leading-tight mt-0.5">
                {dcLabel(dc)}
              </h1>
            </div>
            <div className="text-right text-[11.5px] text-white/85 space-y-0.5 shrink-0">
              <p className="flex items-center justify-end gap-1.5">
                <Calendar size={12} /> {fmtDate(dc.date)}
              </p>
              <p className="flex items-center justify-end gap-1.5">
                <Building2 size={12} /> {expandCode(dc.party) || dc.party || '—'}
              </p>
              <p className="text-white/70">
                {loaded ? 'out from' : 'back to'} {dc.place || '—'}
              </p>
            </div>
          </div>
          {dc.note && <p className="text-[11.5px] text-white/70 mt-2 leading-relaxed">{dc.note}</p>}
        </div>
      </div>

      <div className="max-w-3xl mx-auto p-4 space-y-4">

        {/* ── On this challan ──────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3">
          <Box label={loaded ? 'Went out' : 'Came back'}
            value={`${nos} nos`} sub={`${lines.length} line${lines.length === 1 ? '' : 's'} on this challan`} icon={FileText} />
          <Box label="Weight" value={kgFmt(weight)} sub="as written on the lines" icon={Scale} />
        </div>

        {/* ── The balance, which is the reason for scanning it ─────────── */}
        {bal && (
          <div className="card">
            <p className="section-title text-base mb-1 flex items-center gap-2">
              {bal.pendingNos > 0
                ? <TriangleAlert size={15} style={{ color: 'var(--amber, #f59e0b)' }} />
                : <CircleCheck size={15} style={{ color: 'var(--green)' }} />}
              {loaded ? 'Against this load' : `Against ${dcLabel(bal.dc)}`}
            </p>
            <p className="section-sub mb-3">
              {bal.pendingNos > 0
                ? `${bal.pendingNos} nos still standing at ${expandCode(bal.dc.party) || bal.dc.party}`
                : bal.sentNos === 0
                ? 'Nothing written on the load yet'
                : 'Everything on this load has come back'}
            </p>

            <div className="grid grid-cols-3 gap-2 text-center">
              <Fig label="Out" nos={bal.sentNos} kg={bal.sentKg} />
              <Fig label="Back" nos={bal.backNos} kg={bal.backKg} />
              <Fig label="Still out" nos={bal.pendingNos} kg={null}
                tone={bal.pendingNos > 0 ? 'var(--amber, #f59e0b)' : 'var(--green)'} />
            </div>

            {/* The challan being read is not news to the man holding it, so a
                return lists the others against the load and not itself. */}
            {others.length > 0 && (
              <p className="text-[11.5px] mt-3 pt-3" style={{ color: 'var(--text-3)', borderTop: '1px solid var(--border-2)' }}>
                {loaded ? 'Came back on' : 'Also came back on'}{' '}
                {others.map((r, i) => (
                  <span key={r.id}>
                    {i > 0 && ', '}
                    <Link to={`/scan/dc/${r.id}`} className="font-medium" style={{ color: 'var(--brand)' }}>
                      {dcLabel(r)}
                    </Link>
                    <span style={{ color: 'var(--text-4)' }}> · {fmtDate(r.date)}</span>
                  </span>
                ))}
              </p>
            )}

            {/* Which product, and how many of it — the question actually asked
                when a load is short. */}
            {bal.pending.length > 0 && (
              <div className="mt-3 pt-3" style={{ borderTop: '1px solid var(--border-2)' }}>
                <p className="text-[10px] font-semibold uppercase tracking-wider mb-1.5"
                  style={{ color: 'var(--text-4)' }}>Still at the coater</p>
                <div className="space-y-1">
                  {bal.pending.map(p => (
                    <div key={p.key} className="flex items-baseline justify-between gap-3 text-[12px]">
                      <span className="truncate" style={{ color: 'var(--text-2)' }}>{p.name || p.code || '—'}</span>
                      <span className="shrink-0 tabular-nums font-medium" style={{ color: 'var(--amber, #f59e0b)' }}>
                        {p.pendingNos} nos
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {against && (
          <Link to={`/scan/dc/${against.id}`} className="card flex items-center gap-2 !py-3"
            style={{ color: 'var(--brand)' }}>
            <ArrowLeft size={15} />
            <span className="text-[12.5px] font-medium">
              This return is against {dcLabel(against)} · {fmtDate(against.date)}
            </span>
          </Link>
        )}

        {dc.kind === 'received' && !against && (
          <p className="text-[11.5px] px-1" style={{ color: 'var(--text-4)' }}>
            No load is named on this return, so it counts for{' '}
            {expandCode(dc.party) || dc.party} but not against any one challan.
          </p>
        )}

        {/* ── The lines ────────────────────────────────────────────────── */}
        <div className="card">
          <p className="section-title text-base mb-1">The lines on it</p>
          <p className="section-sub mb-3">As written on {dcLabel(dc)}</p>

          {lines.length === 0 ? (
            <p className="text-[12px] py-4 text-center" style={{ color: 'var(--text-4)' }}>
              Nothing written on this challan yet.
            </p>
          ) : (
            <div className="space-y-2">
              {lines.map(l => (
                <div key={l.id} className="flex items-start justify-between gap-3 pb-2"
                  style={{ borderBottom: '1px solid var(--border-2)' }}>
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium leading-snug" style={{ color: 'var(--text-1)' }}>
                      {l.name || '—'}
                    </p>
                    <p className="text-[10.5px] mt-0.5" style={{ color: 'var(--text-4)' }}>
                      {l.code || '—'}
                      {l.colour ? ` · ${colourLabel(l.colour)}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[12.5px] font-semibold tabular-nums" style={{ color: 'var(--text-1)' }}>
                      {l.nos} nos
                    </p>
                    <p className="text-[10.5px] tabular-nums" style={{ color: 'var(--text-4)' }}>
                      {l.kg === null ? 'weighed above' : kgFmt(l.kg)}
                    </p>
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-[12px] font-semibold" style={{ color: 'var(--text-2)' }}>Total</span>
                <span className="text-[12.5px] font-semibold tabular-nums" style={{ color: 'var(--text-1)' }}>
                  {nos} nos · {kgFmt(weight)}
                </span>
              </div>
            </div>
          )}
        </div>

        <Link to="/coat-book" className="btn w-full justify-center">
          <BookOpen size={15} /> Open the coating book
        </Link>

        <p className="text-center text-[10.5px] pb-4" style={{ color: 'var(--text-4)' }}>
          Read from the book as it stands now · {COMPANY.name}
        </p>
      </div>
    </div>
  )
}

/* ── A challan nobody wrote ───────────────────────────────────────────────
   A printed QR outlives the challan it was printed for — a sheet can be
   voided and the paper stays on a nail in the office. Saying which number was
   scanned is what lets somebody work out whose paper it is. */
function NotFound({ id }: { id: string }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ background: 'var(--bg-main)' }}>
      <div className="card max-w-sm text-center">
        <TriangleAlert size={22} className="mx-auto mb-2" style={{ color: 'var(--amber, #f59e0b)' }} />
        <p className="section-title text-base mb-1">This challan is not in the book</p>
        <p className="section-sub mb-4">
          The code scanned reads <span className="font-mono text-[11px]">{id || '—'}</span>, and no challan of that
          reference is in the coating book. It may have been deleted after the sheet was printed.
        </p>
        <Link to="/coat-book" className="btn w-full justify-center">
          <BookOpen size={15} /> Open the coating book
        </Link>
      </div>
    </div>
  )
}

const Box = ({ label, value, sub, icon: Icon }: {
  label: string; value: string; sub: string; icon: typeof FileText
}) => (
  <div className="card !p-3">
    <p className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
      style={{ color: 'var(--text-4)' }}>
      <Icon size={12} /> {label}
    </p>
    <p className="text-lg font-semibold tabular-nums mt-1" style={{ color: 'var(--text-1)' }}>{value}</p>
    <p className="text-[10.5px]" style={{ color: 'var(--text-4)' }}>{sub}</p>
  </div>
)

const Fig = ({ label, nos, kg, tone }: {
  label: string; nos: number; kg: number | null; tone?: string
}) => (
  <div className="rounded-lg py-2" style={{ background: 'var(--bg-card2)', border: '1px solid var(--border-2)' }}>
    <p className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--text-4)' }}>{label}</p>
    <p className="text-base font-semibold tabular-nums" style={{ color: tone ?? 'var(--text-1)' }}>{nos}</p>
    <p className="text-[10px] tabular-nums" style={{ color: 'var(--text-4)' }}>{kg === null ? 'nos' : kgFmt(kg)}</p>
  </div>
)
