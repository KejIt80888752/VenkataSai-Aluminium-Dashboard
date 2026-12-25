import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Scale, Plus } from 'lucide-react'
import { PageHead, SearchBox, Select, ExportBtn, TableCard, Pager, usePaged, Empty, Pill, useChartTheme } from '@/components/ui'
import { PURCHASES, TOTALS, monthlySales, type Purchase } from '@/data/txns'
import { SUPPLIERS } from '@/data/parties'
import { inr, inrShort, fmtDate, csvDownload } from '@/lib/utils'
import { FY, COMPANY } from '@/data/company'
import { useCrud } from '@/lib/store'
import { CrudBar, RowActions, RecordModal, EditedDot, type Field, type Rec } from '@/components/crud'
import DocBuilder, { type BuiltDoc, amountOf } from '@/components/DocBuilder'

const FIELDS: Field[] = [
  { key: 'no',       label: 'Bill no', required: true },
  { key: 'date',     label: 'Bill date', type: 'date', required: true },
  { key: 'dueDate',  label: 'Due date', type: 'date' },
  { key: 'supplier', label: 'Supplier', required: true },
  { key: 'gstin',    label: 'Supplier GSTIN' },
  { key: 'state',    label: 'State' },
  { key: 'category', label: 'Category' },
  { key: 'logistics',label: 'Logistics company', hint: 'Who carried it' },
  { key: 'lrNo',     label: 'LR number' },
  { key: 'freight',  label: 'Freight paid', type: 'number' },
  { key: 'taxable',  label: 'Taxable value', type: 'number', required: true },
  { key: 'cgst',     label: 'CGST', type: 'number' },
  { key: 'sgst',     label: 'SGST', type: 'number' },
  { key: 'igst',     label: 'IGST', type: 'number' },
  { key: 'total',    label: 'Bill total', type: 'number', required: true },
  { key: 'paid',     label: 'Paid so far', type: 'number' },
  { key: 'weightKg', label: 'Weight (kg)', type: 'number' },
  { key: 'status',   label: 'Status', type: 'select', options: ['Paid', 'Partial', 'Unpaid', 'Overdue', 'Cancelled'] },
  /* ── Signing for the material ─────────────────────────────────────────
     Theirs, on 25-12: "give an option to enter sign and date that I have
     received authentication — thus confirming that I have received
     material." A bill arriving and a lorry being unloaded are two events,
     and the gap between them is where a short delivery hides. */
  { key: 'receivedBy', label: 'Material received by', hint: 'Who signed for the goods against this bill' },
  { key: 'receivedOn', label: 'Material received on', type: 'date' },
]

const idOf = (p: Purchase) => p.no

export default function Purchases() {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('All Status')
  const [sup, setSup] = useState('All Suppliers')
  const [carrier, setCarrier] = useState('All Carriers')
  const t = useChartTheme()
  const [edit, setEdit] = useState<Purchase | null>(null)
  const [raising, setRaising] = useState(false)
  const crud = useCrud<Purchase>('purchases', PURCHASES, idOf)
  const list = crud.rows

  const rows = useMemo(() => list.filter(p =>
    (status === 'All Status' || p.status === status) &&
    (sup === 'All Suppliers' || p.supplier === sup) &&
    (carrier === 'All Carriers' || p.logistics === carrier) &&
    (q === '' || `${p.no} ${p.supplier} ${p.category} ${p.logistics} ${p.lrNo}`.toLowerCase().includes(q.toLowerCase())),
  ).sort((a, b) => b.date.localeCompare(a.date)), [list, q, status, sup, carrier])

  const paged = usePaged(rows, 12)
  const totalKg = list.reduce((s, p) => s + p.weightKg, 0)

  const bySupplier = SUPPLIERS.map(s => ({
    name: s.name.split(' ').slice(0, 2).join(' '),
    value: Math.round(list.filter(p => p.supplierId === s.id).reduce((a, p) => a + p.taxable, 0)),
  })).sort((a, b) => b.value - a.value)

  const exportCsv = () => csvDownload('vsa-purchase-register.csv', [
    ['Bill No', 'Date', 'Due Date', 'Supplier', 'GSTIN', 'Category', 'Logistics', 'LR No', 'Freight',
     'Taxable', 'CGST', 'SGST', 'IGST', 'Total', 'Paid', 'Balance', 'Status',
     'Material received by', 'Material received on'],
    ...rows.map(p => [p.no, p.date, p.dueDate, p.supplier, p.gstin, p.category, p.logistics, p.lrNo, p.freight,
                      p.taxable, p.cgst, p.sgst, p.igst, p.total, p.paid, p.total - p.paid, p.status,
                      p.receivedBy ?? '', p.receivedOn ?? '']),
    [], ['Freight by carrier'], ['Logistics', 'Loads', 'Freight'],
    ...[...new Set(rows.map(r => r.logistics))].map(c => [
      c, rows.filter(r => r.logistics === c).length,
      rows.filter(r => r.logistics === c).reduce((a, r) => a + r.freight, 0),
    ]),
  ])

  return (
    <div>
      <PageHead title="Purchase Invoice" sub={`Inward bills from extrusion mills, stockists and hardware agencies · ${FY}`}>
        <ExportBtn onClick={exportCsv} />
        <Select value={carrier} onChange={setCarrier}
          options={['All Carriers', ...[...new Set(PURCHASES.map(p => p.logistics))].sort()]}
          className="min-w-[13rem]" />
        <CrudBar noun="Purchase Bill" fields={FIELDS} changes={crud.changes} onRestore={crud.restore}
          onAdd={rec => crud.add(asPurchase(rec))}
          onImport={recs => crud.addMany(recs.map((r, i) => asPurchase(r, i)))} />
        <button className="btn" onClick={() => setRaising(true)}>
          <Plus size={14} /> New bill with lines
        </button>
      </PageHead>

      <DocBuilder open={raising} onClose={() => setRaising(false)} kind="Purchase Bill"
        docNo="" owner="D. Nageswara Rao" onSave={d => crud.add(billFrom(d))} />

      {/* The shop asked for the cards to come off the working screens —
          "everywhere, every time, it is becoming clumsy" — so the figures
          for this page now live on Figures at a Glance. */}
      <p className="text-[11.5px] mb-4 flex items-center gap-1.5" style={{ color: 'var(--text-4)' }}>
        <Scale size={12} />
        {PURCHASES.length} bills · {inr(TOTALS.purchases)} taxable · {inr(TOTALS.payable)} still payable ·
        {' '}{totalKg.toLocaleString('en-IN')} kg.
        {' '}<Link to="/stats" className="underline" style={{ color: 'var(--brand)' }}>Figures at a Glance</Link>
        {' '}carries the rest.
      </p>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-5">
        <div className="card">
          <p className="section-title text-base mb-1">Monthly Purchases</p>
          <p className="section-sub mb-3">Buying pattern across the year</p>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={monthlySales} barSize={26} margin={{ left: -6 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={t.grid} vertical={false} />
              <XAxis dataKey="m" tick={t.tick} axisLine={false} tickLine={false} />
              <YAxis tick={t.tick} axisLine={false} tickLine={false} tickFormatter={inrShort} width={62} />
              <Tooltip contentStyle={t.tooltip} formatter={(v: number) => [inr(v), 'Purchases']} cursor={{ fill: 'rgba(15,91,143,.06)' }} />
              <Bar isAnimationActive={false} dataKey="purchases" fill="#0f5b8f" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <p className="section-title text-base mb-1">Spend by Supplier</p>
          <p className="section-sub mb-3">Taxable purchase value</p>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={bySupplier} layout="vertical" margin={{ left: 30, right: 12 }} barSize={14}>
              <CartesianGrid strokeDasharray="3 3" stroke={t.grid} horizontal={false} />
              <XAxis type="number" tick={t.tick} axisLine={false} tickLine={false} tickFormatter={inrShort} />
              <YAxis type="category" dataKey="name" tick={{ ...t.tick, fontSize: 10 }} axisLine={false} tickLine={false} width={110} />
              <Tooltip contentStyle={t.tooltip} formatter={(v: number) => [inr(v), 'Purchases']} cursor={{ fill: 'rgba(15,91,143,.06)' }} />
              <Bar isAnimationActive={false} dataKey="value" fill="#2b8fd4" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search bill no, supplier…" />
        <Select value={status} onChange={setStatus} options={['All Status', 'Paid', 'Partial', 'Unpaid', 'Overdue']} />
        <Select value={sup} onChange={setSup} options={['All Suppliers', ...SUPPLIERS.map(s => s.name)]} />
      </div>

      <div className="card mb-5">
        <p className="section-title text-base mb-1">Freight by Carrier</p>
        <p className="section-sub mb-3">
          What each transporter has carried and what they have been paid — the reason the filter exists
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {[...new Set(PURCHASES.map(p => p.logistics))].sort().map(c => {
            const loads = list.filter(p => p.logistics === c)
            const freight = loads.reduce((a, p) => a + p.freight, 0)
            const picked = carrier === c
            return (
              <button key={c} onClick={() => setCarrier(picked ? 'All Carriers' : c)}
                className="text-left rounded-lg p-2.5 transition-colors"
                style={{
                  background: 'var(--bg-card2)',
                  border: `1px solid ${picked ? 'var(--brand)' : 'var(--border-2)'}`,
                }}>
                <p className="text-[11px] leading-tight truncate" style={{ color: 'var(--text-2)' }}>{c}</p>
                <p className="text-sm font-bold tabular-nums mt-0.5" style={{ color: 'var(--text-1)' }}>
                  {freight ? inr(freight) : '—'}
                </p>
                <p className="text-[10px]" style={{ color: 'var(--text-4)' }}>{loads.length} loads</p>
              </button>
            )
          })}
        </div>
      </div>

      <TableCard>
        <thead>
          <tr><th>Bill No</th><th>Date</th><th>Supplier</th><th>Carried By</th><th>Category</th><th className="num">Taxable</th><th className="num">Total</th><th className="num">Balance</th><th>Received</th><th>Status</th><th /></tr>
        </thead>
        <tbody>
          {paged.slice.map(p => (
            <tr key={p.id}>
              <td className="font-medium whitespace-nowrap" style={{ color: 'var(--text-1)' }}>
                <EditedDot isNew={crud.isNew(p.no)} isEdited={crud.isEdited(p.no)} />{p.no}
              </td>
              <td className="whitespace-nowrap text-xs">{fmtDate(p.date)}</td>
              <td className="max-w-[15rem] truncate">{p.supplier}</td>
              <td className="text-xs whitespace-nowrap">
                {p.logistics}
                {p.lrNo !== '—' && <span className="block text-[10px]" style={{ color: 'var(--text-4)' }}>{p.lrNo}</span>}
              </td>
              <td className="text-xs whitespace-nowrap">{p.category}</td>
              <td className="num tabular-nums">{inr(p.taxable)}</td>
              <td className="num tabular-nums font-semibold" style={{ color: 'var(--text-1)' }}>{inr(p.total)}</td>
              <td className={`num tabular-nums ${p.total - p.paid > 0 ? 'text-red-500 font-medium' : ''}`}>
                {p.total - p.paid > 0 ? inr(p.total - p.paid) : '—'}
              </td>
              {/* Signed for, or not yet — theirs, on 25-12. */}
              <td className="text-[11px] whitespace-nowrap">
                {p.receivedBy?.trim()
                  ? <span style={{ color: 'var(--green)' }}>
                      {p.receivedBy.trim()}{p.receivedOn ? ` · ${fmtDate(p.receivedOn)}` : ''}
                    </span>
                  : <span style={{ color: 'var(--amber, #f59e0b)' }}>Not signed for</span>}
              </td>
              <td><Pill s={p.status} /></td>
              <td><RowActions label={p.no} onEdit={() => setEdit(p)} onDelete={() => crud.remove(p.no)} /></td>
            </tr>
          ))}
        </tbody>
      </TableCard>

      <RecordModal open={!!edit} title={`Edit ${edit?.no ?? ''}`} fields={FIELDS}
        initial={edit as Rec | null}
        onSave={rec => { if (edit) crud.update(edit.no, rec as Partial<Purchase>); setEdit(null) }}
        onClose={() => setEdit(null)}
        onDelete={() => { if (edit) crud.remove(edit.no); setEdit(null) }} />
      {rows.length === 0 && <Empty msg="No purchase bills match these filters" />}
      <Pager {...paged} />
    </div>
  )
}

/**
 * A bill raised off the material rather than off a typed total.
 *
 * The number and the date are the supplier's, taken from the paper. The
 * taxable value, the tax and the total are what the lines come to, and the
 * weight is the weight on those lines — so the bill can be held against a
 * despatch sheet instead of being taken on trust.
 */
function billFrom(d: BuiltDoc): Purchase {
  const half = +(d.tax / 2).toFixed(2)
  const kgOnBill = +d.lines.reduce((s, l) => s + (l.basis === 'kg' ? l.kg : 0), 0).toFixed(3)
  return {
    id: `P-${Date.now().toString(36)}`,
    no: d.no, date: d.date, dueDate: d.validTill,
    supplierId: '', supplier: d.clientName, gstin: '',
    state: d.interState ? '' : COMPANY.state,
    category: d.subject || 'Extruded Sections',
    logistics: 'Own lorry', lrNo: '—', freight: 0,
    taxable: d.taxable,
    cgst: d.interState ? 0 : half,
    sgst: d.interState ? 0 : half,
    igst: d.interState ? d.tax : 0,
    total: Math.round(d.taxable + d.tax),
    paid: 0, status: 'Unpaid',
    items: d.lines.length,
    weightKg: kgOnBill,
    lines: d.lines.map(l => ({
      code: l.code, name: l.name, hsn: l.hsn,
      unit: l.basis === 'kg' ? 'kg' : 'nos',
      qty: l.basis === 'kg' ? l.kg : l.nos,
      rate: l.rate, gst: l.gst, amount: amountOf(l), cost: amountOf(l),
      productId: l.productId, nos: l.nos,
    })),
  }
}

function asPurchase(r: Rec, i = 0): Purchase {
  const taxable = Number(r.taxable) || 0
  const total   = Number(r.total) || Math.round(taxable * 1.18)
  return {
    id: `P-${Date.now().toString(36)}${i}`,
    supplierId: '', items: 1,
    logistics: r.logistics || 'Own lorry', lrNo: r.lrNo || '—', freight: Number(r.freight) || 0,
    date: r.date || new Date().toISOString().slice(0, 10),
    status: r.status || 'Unpaid',
    ...r,
    taxable, total,
    cgst: Number(r.cgst) || 0, sgst: Number(r.sgst) || 0, igst: Number(r.igst) || 0,
    paid: Number(r.paid) || 0, weightKg: Number(r.weightKg) || 0,
  } as Purchase
}
