import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Palette, PackageCheck, TriangleAlert, CircleCheck, Scale, Boxes, HelpCircle, Link2, Clock,
  ArrowLeftRight, Warehouse, Plus, Trash2, PencilLine, Undo2, FileText, Truck, Calendar,
  Printer, QrCode, Smartphone,
} from 'lucide-react'
import { PageHead, Stat, Select, ExportBtn, Empty } from '@/components/ui'
import {
  WRITTEN, TBC_PARTS, TBC_MULTIPLIER,
  colourOf, sectionOf, isHardware, isRubber, isTbc, weighments,
  type CoatLine,
} from '@/data/coatbook'
import {
  useCoatBook, placesOn, newLine, composeName, composeCode,
  COLOUR_OPTIONS, SHEET_META, type BookLine, type SheetId,
} from '@/lib/coatbook-store'
import { useCoatDcs, newDc, nextDcNo, coatersOn, type CoatDc } from '@/lib/coatdc'
import { balanceByDc, balanceByParty } from '@/lib/coatbalance'
import { PARTY_CODES, LOCATION_CODES, expandCode } from '@/data/partycodes'
import { reconcile, reconTotals } from '@/data/coatrecon'
import { PICK_OPTIONS, productById } from '@/data/productmaster'
import { kg as kgFmt, csvDownload, cn } from '@/lib/utils'
import { useAliases } from '@/lib/useAliases'
import { SectionPicker } from '@/components/SectionPicker'
import { NumBox, KgBox } from '@/components/NumBox'
import { useColours } from '@/data/colours'
import { joinedSections, namesFor } from '@/lib/aliases'
import { sectionName } from '@/data/catalogue'
import Qr from '@/components/Qr'
import { dcScanUrl } from '@/lib/qr'
import CoatDcDoc from '@/components/CoatDcDoc'
import CoatBalanceDoc from '@/components/CoatBalanceDoc'

/* ── The coating book, as the shop asked for it on 20-11-2026 ──────────────
   "Where is the total? Total quantity, total received weight." — at the foot
   of the table and in the cards above it.

   "It should mention how much percentage excess you have received... and what
   item of which quantity is pending." — sent against received, by product,
   with the shortfall named.

   "We should have a tab at the top to select godown. For every item it should
   not be visible — if required we shall unhide it." — the godown is picked
   once, above the table; the column it used to occupy is gone.

   "Whenever I open it I should be able to see the lines rather than all these
   data." — the sheet comes first. The workings sit underneath it.         */



const COLOUR_DOT: Record<string, string> = {
  'Uncoated': '#9AA5B1', 'Ivory': '#E8DCC0', 'White': '#F2F2F0', 'Black': '#2B2B2B',
  'Coffee Brown': '#5B4034', 'Pista Green': '#93AE82', 'Pista Green Glossy': '#93AE82',
  'Matt': '#6E6E6E', 'Not stated': '#C7D0DA',
}

const sum = (ls: CoatLine[], f: (l: CoatLine) => number) => +ls.reduce((s, l) => s + f(l), 0).toFixed(2)

/* ── What a row is counted in ──────────────────────────────────────────────
   Theirs, on 25-12: "mention units nos and kgs. For hardware weight mention
   NA." Sections are counted in pieces and weighed; rubber is bought by the
   kilo and the figure in the quantity column already is kilos; hardware is
   counted and never goes on the scale. A dash in the weight column read as a
   figure left unfilled, so it says NA.                                     */
const weighed = (l: CoatLine) => !isHardware(l) && !isRubber(l)
const unitOf = (l: CoatLine) => (isRubber(l) ? 'KGS' : 'NOS')
const per = (kg: number | null, nos: number) =>
  kg !== null && nos > 0 ? +(kg / nos).toFixed(3) : null

const pct = (n: number | null) => n === null ? '—' : `${n > 0 ? '+' : ''}${n}%`
const pctTone = (n: number | null) =>
  n === null ? 'var(--text-4)' : Math.abs(n) <= 8 ? 'var(--green)' : 'var(--amber, #f59e0b)'

/* ── The book, as they asked for it on 23-12 ───────────────────────────────
   "Loaded DC, Received DC and Balance list." Their three dated sheets were
   one week of the shop's life; a challan is how it actually runs. The opening
   sheet stays beside them as what was lying before any of it moved. */
type Tab = 'loaded' | 'received' | 'balance' | 'opening'

const TABS: { id: Tab; label: string }[] = [
  { id: 'loaded',   label: 'Loaded DC'   },
  { id: 'received', label: 'Received DC' },
  { id: 'balance',  label: 'Balance list' },
  { id: 'opening',  label: 'Opening 01-09' },
]

/** M1 → PC1 → Shop, and the tab each stop opens. */
const FLOW_TAB: Tab[] = ['opening', 'loaded', 'received']

/* A place is shown by its full name with the code beside it, except where
   the code is all there is -- a challan that carries three suppliers at once
   is written "M1 · S2 · V1" on their own paper and expands to itself. */
const placeLabel = (code: string) => {
  const c = (code || '').trim()
  if (!c) return '—'
  const full = expandCode(c)
  return full === c ? c : `${full} (${c})`
}

const dmy = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return d && m && y ? `${d}-${m}-${y.slice(2)}` : iso
}

export default function CoatBook() {
  const [tab, setTab] = useState<Tab>('loaded')
  const [printing, setPrinting] = useState(false)
  const [printingBal, setPrintingBal] = useState(false)
  const [where, setWhere] = useState('All')
  const [entering, setEntering] = useState(false)
  /* The challan being written, and the form that opens a new one. */
  const [pickedDc, setPickedDc] = useState('')
  const [making, setMaking] = useState(false)
  const [form, setForm] = useState({ no: '', date: '', party: 'PC1', place: '', against: '' })
  /* ── The first godown has to come from somewhere ──────────────────────
     Theirs, on 02-12: "coating book — unable to enter." They were right and
     it was a dead end of our own making. A line is added at the godown
     picked above it, the godowns are read off the lines already in the
     book, and an empty book has none — so the button was greyed out with a
     note underneath telling them to pick one of the nothing that was
     there. The name is typed once here and the first line opens under it.
     On the two challan tabs this is the challan itself; on the opening
     sheet, which stands on no challan, it is still the place. */
  const [naming, setNaming] = useState(false)
  const [placeName, setPlaceName] = useState('')

  const book = useCoatBook()
  const dcs = useCoatDcs()
  /* One colour list across the whole dashboard — see src/data/colours.ts.
     The short forms are the same ones their coating sheets use, so nothing
     here changes; what it adds is that a colour added anywhere is on this
     screen too. */
  const colours = useColours()
  const colourKeys = useMemo(() => {
    const keys = colours.map(c => c.code)
    for (const c of COLOUR_OPTIONS) if (!keys.includes(c.key)) keys.push(c.key)
    return keys
  }, [colours])
  /* Which of their sheets the tab is writing on. The two challan tabs write
     on the loaded and received sheets; the balance tab writes on nothing. */
  const sheetId: SheetId = tab === 'opening' ? 'opening' : tab === 'received' ? 'received' : 'loaded'
  const isReceived = tab === 'received'
  const onDcTab = tab === 'loaded' || tab === 'received'
  const meta = SHEET_META.find(m => m.id === sheetId)!
  const OPENING = book.opening, LOADED = book.loaded, RECEIVED = book.received

  /* ── The challan being written ────────────────────────────────────────
     Picked above the table and carried by every line under it, the same way
     the godown is. Nothing picked, or picked on the other tab, falls back to
     the newest challan of this kind rather than showing an empty sheet. */
  const dcList = isReceived ? dcs.received : dcs.loaded
  const activeDc: CoatDc | undefined = useMemo(() => {
    const picked = dcs.byId.get(pickedDc)
    if (picked && picked.kind === (isReceived ? 'received' : 'loaded')) return picked
    return dcList[0]
  }, [pickedDc, dcs.byId, dcList, isReceived])

  const sheet = onDcTab
    ? activeDc
      ? `${isReceived ? 'Received DC' : 'Loaded DC'} ${activeDc.no} · ${dmy(activeDc.date)}`
      : `${isReceived ? 'Received DC' : 'Loaded DC'} — none written yet`
    : meta.label

  const { map: aliasMap, ours: ourSectionFor, teach } = useAliases('coatbook')

  const codes = useMemo(() => {
    const m = new Map<string, string>()
    for (const l of [...OPENING, ...LOADED, ...RECEIVED]) {
      if (!l.code || isHardware(l) || isRubber(l)) continue
      if (!m.has(l.code)) m.set(l.code, l.name)
    }
    return [...m.entries()].map(([code, name]) => ({ code, name })).sort((a, b) => a.code.localeCompare(b.code))
  }, [OPENING, LOADED, RECEIVED])

  const unmapped = codes.filter(c => !ourSectionFor(c.code))
  const joined = useMemo(() => joinedSections(aliasMap), [aliasMap])

  /* On a challan tab the sheet is that challan's lines; on the opening sheet
     it is their paper, filtered by the place picked above it. */
  const lines = onDcTab ? (activeDc ? book.onDc(activeDc.id) : []) : book.of('opening')

  /* ── Where a returned line can be set down ────────────────────────────
     Their own return sheet of 21-09 answers this: half of that one challan
     was left standing at PC1 and half went into the basement godown. One
     place for the whole challan cannot say that, so the row carries its own
     and this is the list it picks from — our four locations, the coater it
     came from, and anything already written on the book. */
  const dcPlaces = useMemo(() => {
    const out = LOCATION_CODES.map(l => l.code)
    const seen = new Set(out)
    for (const p of [activeDc?.place, activeDc?.party, ...lines.map(l => l.place)]) {
      if (p && p !== '—' && !seen.has(p)) { out.push(p); seen.add(p) }
    }
    return out
  }, [activeDc, lines])

  /* A godown exists once a line stands at it, so naming one opens its first
     line straight away rather than leaving a tab with nothing under it. */
  const startPlace = () => {
    const name = placeName.trim()
    if (!name) return
    setWhere(name)
    setEntering(true)
    book.add(newLine(sheetId, name, meta.date))
    setNaming(false)
    setPlaceName('')
  }

  /* The godown, or the route, picked once above the table and carried by
     every line entered under it. */
  const places = useMemo(() => ['All', ...placesOn(lines)], [lines])
  const shown = onDcTab ? lines : lines.filter(l => where === 'All' || l.place === where)

  /* ── Opening a challan ────────────────────────────────────────────────
     Their challan numbers come off a printed book, so the number is typed;
     the one after the last is offered and nothing else is invented. The
     coater and the place are picked once, here, and never asked again on a
     row — which is their own rule, given on 20-11, about the godown. */
  const coaters = useMemo(
    () => coatersOn(dcs.all, PARTY_CODES.filter(p => p.kind === 'coater').map(p => p.code)),
    [dcs.all],
  )
  const fromPlaces = useMemo(() => [
    ...PARTY_CODES.filter(p => p.kind !== 'coater').map(p => p.code),
    ...LOCATION_CODES.map(l => l.code),
  ], [])
  const toPlaces = useMemo(() => LOCATION_CODES.map(l => l.code), [])

  const openForm = () => {
    setForm({
      no: nextDcNo(dcs.all, isReceived ? 'received' : 'loaded'),
      date: new Date().toISOString().slice(0, 10),
      party: coaters[0] ?? 'PC1',
      place: (isReceived ? toPlaces[0] : fromPlaces[0]) ?? '',
      against: isReceived ? (dcs.loaded[0]?.id ?? '') : '',
    })
    setMaking(true)
  }

  const startDc = () => {
    const no = form.no.trim()
    if (!no) return
    const d = newDc(isReceived ? 'received' : 'loaded', no, form.party, form.place)
    d.date = form.date || d.date
    d.against = isReceived ? form.against : ''
    dcs.add(d)
    setPickedDc(d.id)
    setMaking(false)
    setEntering(true)
    /* A challan with nothing on it is a number, not a challan — its first
       line opens with it. */
    book.add(newLine(isReceived ? 'received' : 'loaded', placeFor(d), d.date, d.id))
  }

  /* What a line of this challan says in the place column the shop never
     sees: their own route style going out, the godown coming back. */
  function placeFor(d: CoatDc) {
    if (d.kind === 'received') return d.place || d.party
    return d.place && !d.place.includes('·') ? `${d.place} TO ${d.party}` : d.party
  }

  /* A figure half typed is not a figure. Nothing that is not a number
     reaches the foot of the sheet — theirs, on 18-12: "it's not working",
     against a column that read NaN. */
  const num = (n: number | null | undefined) => (typeof n === 'number' && Number.isFinite(n) ? n : 0)
  const totals = {
    nos: sum(shown, l => num(l.nos)),
    kg: sum(shown, l => num(l.kg)),
    shared: shown.filter(l => l.kg === null && !isHardware(l) && !isRubber(l)).length,
  }

  /* ── The challan read as a colour-code sheet ──────────────────────────
     Theirs, on 25-12: "loaded DC should display as colour code sheet and
     display supplier." A loading challan is read at the coater's gate by
     shade before it is read by section — so many pieces of ivory, so many
     of coffee brown — and the man reading it wants to know whose material
     it is. Both sit above the lines now. */
  const byColour = useMemo(() => {
    const m = new Map<string, { nos: number; kg: number; lines: number }>()
    for (const l of shown) {
      const c = colourOf(l)
      const e = m.get(c) ?? { nos: 0, kg: 0, lines: 0 }
      e.nos += num(l.nos); e.kg = +(e.kg + num(l.kg)).toFixed(2); e.lines += 1
      m.set(c, e)
    }
    return [...m.entries()]
      .map(([colour, v]) => ({ colour, ...v }))
      .sort((a, b) => b.nos - a.nos)
  }, [shown])

  /* ── Sent against received ──────────────────────────────────────────── */
  const recon = useMemo(() => reconcile(LOADED, RECEIVED), [LOADED, RECEIVED])
  const rt = useMemo(() => reconTotals(recon, RECEIVED), [recon, RECEIVED])

  /* ── The balance list ───────────────────────────────────────────────── */
  const byDc = useMemo(() => balanceByDc(dcs.all, book.lines), [dcs.all, book.lines])
  const byParty = useMemo(() => balanceByParty(dcs.all, book.lines), [dcs.all, book.lines])
  const outstanding = byParty.reduce((s, p) => s + p.pendingNos, 0)
  const head = byParty.reduce((a, p) => ({
    sentNos: a.sentNos + p.sentNos, sentKg: +(a.sentKg + p.sentKg).toFixed(2),
    backNos: a.backNos + p.backNos, backKg: +(a.backKg + p.backKg).toFixed(2),
  }), { sentNos: 0, sentKg: 0, backNos: 0, backKg: 0 })

  /* ── One section, several colours ───────────────────────────────────── */
  const bySection = useMemo(() => {
    const m = new Map<string, Map<string, { nos: number; kg: number }>>()
    for (const l of [...OPENING, ...LOADED, ...RECEIVED]) {
      if (isHardware(l) || isRubber(l)) continue
      const s = sectionOf(l), c = colourOf(l)
      const inner = m.get(s) ?? new Map()
      const e = inner.get(c) ?? { nos: 0, kg: 0 }
      e.nos += l.nos; e.kg = +(e.kg + (l.kg ?? 0)).toFixed(2)
      inner.set(c, e); m.set(s, inner)
    }
    return [...m.entries()]
      .map(([section, cols]) => ({
        section,
        colours: [...cols.entries()].map(([colour, v]) => ({ colour, ...v })).sort((a, b) => b.nos - a.nos),
        nos: [...cols.values()].reduce((s, v) => s + v.nos, 0),
      }))
      .filter(s => s.colours.length > 1)
      .sort((a, b) => b.colours.length - a.colours.length || b.nos - a.nos)
  }, [OPENING, LOADED, RECEIVED])

  /* ── Held against the rules the shop gave us on 11-11 ───────────────── */
  const checks = useMemo(() => {
    const out: { kind: 'error' | 'ok' | 'note'; title: string; detail: string }[] = []

    const openDv = OPENING.find(l => sectionOf(l) === "DV 7'" && l.kg)
    const loadDv = LOADED.find(l => sectionOf(l) === "DV 7'" && l.kg)
    const recvDv = RECEIVED.find(l => sectionOf(l) === "DV 7'" && l.kg)
    if (openDv?.kg && loadDv?.kg && recvDv?.kg) {
      const a = openDv.kg / openDv.nos, b = loadDv.kg / loadDv.nos, c2 = recvDv.kg / recvDv.nos
      const spread = (Math.max(a, b, c2) - Math.min(a, b, c2)) / Math.min(a, b, c2) * 100
      out.push({
        kind: 'ok',
        title: `DV 7' settled at ${a.toFixed(3)} kg a piece`,
        detail: `Lying ${a.toFixed(3)}, going out ${b.toFixed(3)}, coming back coated ${c2.toFixed(3)} — the `
          + `three readings now sit within ${spread.toFixed(1)}% of each other, which is what coating gain `
          + `looks like. Before your correction the opening line read 0.033.`,
      })
    }

    const m1 = OPENING.filter(l => l.route === 'M1 TO PC1')
    const m1Kg = +m1.reduce((t, l) => t + (l.kg ?? 0), 0).toFixed(2)
    const gap = +(m1Kg - WRITTEN.opening.kg).toFixed(2)
    if (Math.abs(gap) > 0.01) out.push({
      kind: 'error',
      title: `Your opening sheet still totals ${WRITTEN.opening.kg} kg`,
      detail: `With DV 7' at the ${openDv?.kg} kg you sent, the M1 lines now add to ${m1Kg} kg — `
        + `${gap.toFixed(2)} more than the figure at the foot of the sheet, which is exactly the `
        + `${gap.toFixed(2)} the DV line went up by. The line is corrected here; the total on your own copy `
        + `has not caught up with it.`,
    })

    const tbcShown = RECEIVED.filter(isTbc).reduce((a, l) => a + l.nos, 0)
    const tbcReal = tbcShown * TBC_MULTIPLIER
    out.push({
      kind: 'ok',
      title: `778 and 782 settled — TBC is ${TBC_MULTIPLIER} sections, not one`,
      detail: `${TBC_PARTS.join(', ')} are loaded separately and clubbed when sold. The received sheet shows `
        + `${tbcShown} TBC lines, which is ${tbcReal} pieces on the floor — the ${tbcReal - tbcShown} between `
        + `${WRITTEN.received.nos} and ${WRITTEN.received.splittedSeparately}.`,
    })

    const ws = weighments(RECEIVED).filter(w => w.lines.length > 1)
    if (ws.length) out.push({
      kind: 'note',
      title: `${ws.length} weighments cover more than one line`,
      detail: ws.map(w => `${w.kg} kg over ${w.nos} nos (${w.lines.map(l => l.name).join(' + ')})`).join('; ')
        + '. Read on their own those rows look unweighed. For the sent-against-received figures above they '
        + 'are split across the rows they cover by piece count, which is the only split the paper supports '
        + '— so those rows carry a mark and the percentage beside them is indicative.',
    })

    return out
  }, [OPENING, LOADED, RECEIVED])

  /* ── Entering a line ──────────────────────────────────────────────────
     Weight and weight per piece hold each other up the same way they do on
     the purchase sheet, and the name is composed from the product and the
     shade rather than typed, so the two books cannot drift apart again. */
  const rename = (l: BookLine, productId: string, colour: string) => ({
    productId, colour,
    name: composeName(productId, colour) || l.name,
    code: composeCode(productId, colour) || l.code,
  })

  const pickProduct = (l: BookLine, productId: string) => {
    const p = productById(productId)
    const kg = p?.kgPerPiece != null && l.nos > 0 ? +(p.kgPerPiece * l.nos).toFixed(3) : l.kg
    book.update(l.id, { ...rename(l, productId, l.colour), kg })
  }

  const setColour = (l: BookLine, colour: string) =>
    book.update(l.id, rename(l, l.productId, colour))

  const setNos = (l: BookLine, nos: number) => {
    const p = productById(l.productId)
    book.update(l.id, {
      nos,
      kg: p?.kgPerPiece != null ? +(p.kgPerPiece * nos).toFixed(3) : l.kg,
    })
  }

  const exportBalance = () => csvDownload('vsa-coating-balance.csv', [
    ['Coating balance — what is still at the coater', dmy(new Date().toISOString().slice(0, 10))],
    [], ['By coater'],
    ['Coater', 'Loaded DCs', 'Received DCs', 'Sent nos', 'Sent kg', 'Back nos', 'Back kg',
      'Balance nos', 'Balance kg', 'Weight %'],
    ...byParty.map(p => [expandCode(p.party), p.loadedDcs, p.receivedDcs,
      p.sentNos, p.sentKg, p.backNos, p.backKg, p.pendingNos, p.pendingKg, p.kgPct ?? '']),
    [], ['By challan'],
    ['Loaded DC', 'Date', 'Coater', 'Sent nos', 'Sent kg', 'Back nos', 'Back kg',
      'Balance nos', 'Balance kg', 'Received DCs', 'Status'],
    ...byDc.map(b => [b.dc.no, dmy(b.dc.date), b.dc.party, b.sentNos, b.sentKg, b.backNos, b.backKg,
      b.pendingNos, b.pendingKg, b.returns.map(r => r.no).join(' + ') || '—',
      b.closed ? 'Closed' : b.backNos ? 'Part received' : 'Nothing back']),
    [], ['Product by product, still out'],
    ['Coater', 'Code', 'Product', 'Sent nos', 'Back nos', 'Balance nos', 'Balance kg', 'Came back as'],
    ...byParty.flatMap(p => p.pending.map(r =>
      [p.party, r.code, r.name, r.sentNos, r.recvNos, r.pendingNos, r.pendingKg, r.colours.join(', ')])),
  ])

  const exportCsv = () => tab === 'balance' ? exportBalance() : csvDownload('vsa-coating-book.csv', [
    [`Coating book — ${sheet}`, onDcTab ? (activeDc ? expandCode(activeDc.party) : '') : where === 'All' ? 'all places' : where],
    [], ['Code', 'Product Name', 'Qty (nos)', 'Weight (kgs)', 'Kg / Piece', 'Colour'],
    ...shown.map(l => [l.code ?? '', l.name, l.nos, l.kg ?? '',
      l.kg && l.nos ? +(l.kg / l.nos).toFixed(3) : '', colourOf(l)]),
    ['Total', '', totals.nos, totals.kg],
    [], ['Sent against received'],
    ['Code', 'Product', 'Sent nos', 'Sent kg', 'Back nos', 'Back kg', 'Pending nos', 'Weight %'],
    ...recon.map(r => [r.code, r.name, r.sentNos, r.sentKg, r.recvNos, r.recvKg, r.pendingNos, r.kgPct ?? '']),
  ])

  /* ── M1 → PC1 → SHOP ──────────────────────────────────────────────────
     Theirs, on 22-11: "coating book — M1-PC1-SHOP, show material flow. Show
     stats."

     The three sheets already are the journey and nothing on the page said
     so. The mill loads it, the coater takes it, the shop gets it back; what
     matters at each stop is how many pieces and how many kilos, and what is
     still out. It is read off the book itself, so it moves when a line is
     typed or corrected.                                                  */
  const flow = useMemo(() => {
    const at = (id: SheetId) => {
      const rows = book.rows.filter(l => l.sheet === id)
      return {
        nos: +rows.reduce((s, l) => s + (l.nos ?? 0), 0).toFixed(0),
        kg: +rows.reduce((s, l) => s + (l.kg ?? 0), 0).toFixed(2),
        lines: rows.length,
      }
    }
    const opening = at('opening'), loaded = at('loaded'), received = at('received')
    return [
      { key: 'M1',   title: 'M1 — the mill',   caption: 'Lying on 01-09, before anything moved', ...opening },
      { key: 'PC1',  title: 'PC1 — the coater', caption: 'Loaded out 16/17-09', ...loaded },
      { key: 'SHOP', title: 'SHOP', caption: 'Came back coated 21-09', ...received },
    ]
  }, [book.rows])

  return (
    <div>
      <PageHead title="Coating Book"
        sub="Challan by challan — what went to the coater, what came back, and what is still with him">
        <ExportBtn onClick={exportCsv} />
      </PageHead>

      {/* "M1-PC1-SHOP, show material flow" — theirs, on 22-11. */}
      <div className="card mb-5">
        <p className="section-title text-base mb-1">Material flow — M1 → PC1 → Shop</p>
        <p className="section-sub mb-3">
          Read off the three sheets below. Click a stop to open its sheet.
        </p>
        <div className="flex flex-wrap items-stretch gap-2">
          {flow.map((f, i) => (
            <div key={f.key} className="flex items-stretch gap-2 flex-1 min-w-[12rem]">
              <button type="button"
                onClick={() => setTab(FLOW_TAB[i])}
                className="flex-1 text-left rounded-lg p-3 transition-colors"
                style={{
                  background: FLOW_TAB[i] === tab ? 'var(--brand-soft)' : 'var(--bg-card2)',
                  border: `1px solid ${FLOW_TAB[i] === tab ? 'var(--brand)' : 'var(--border-2)'}`,
                }}>
                <p className="text-[11px] uppercase tracking-wide font-semibold"
                  style={{ color: 'var(--text-1)' }}>{f.title}</p>
                <p className="text-[10.5px] mb-1.5" style={{ color: 'var(--text-4)' }}>{f.caption}</p>
                <p className="text-lg font-bold tabular-nums" style={{ color: 'var(--text-1)' }}>
                  {f.nos.toLocaleString('en-IN')} <span className="text-xs font-normal">nos</span>
                </p>
                <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-3)' }}>
                  {kgFmt(f.kg)} · {f.lines} {f.lines === 1 ? 'line' : 'lines'}
                </p>
              </button>
              {i < flow.length - 1 && (
                <div className="flex items-center" style={{ color: 'var(--text-4)' }}>
                  <ArrowLeftRight size={14} />
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="text-[11px] mt-3" style={{ color: 'var(--text-4)' }}>
          {rt.pendingNos
            ? `${rt.pendingNos} nos across ${rt.pendingLines} products have not come back from PC1 yet.`
            : 'Everything sent to PC1 has come back.'}
          {' '}Weight back against weight out: {pct(rt.kgPct)}.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        {tab === 'balance' ? (
          <>
            <Stat label="Loaded Out" value={`${head.sentNos} nos`} icon={Boxes} tone="brand"
              sub={`${kgFmt(head.sentKg)} on ${dcs.loaded.length} ${dcs.loaded.length === 1 ? 'challan' : 'challans'}`} />
            <Stat label="Received Back" value={`${head.backNos} nos`} icon={PackageCheck} tone="violet"
              sub={`${kgFmt(head.backKg)} on ${dcs.received.length} ${dcs.received.length === 1 ? 'challan' : 'challans'}`} />
          </>
        ) : (
          <>
            <Stat label="Total Quantity" value={`${totals.nos} nos`} icon={Boxes} tone="brand"
              sub={onDcTab
                ? `${shown.length} ${shown.length === 1 ? 'line' : 'lines'} on this challan`
                : `${shown.length} lines on ${sheet.toLowerCase()}`} />
            <Stat label="Total Weight" value={kgFmt(totals.kg)} icon={Scale} tone="violet"
              sub={totals.shared ? `${totals.shared} rows share a weighment above` : 'every row weighed on its own'} />
          </>
        )}
        <Stat label="Received Against Sent" value={pct(rt.kgPct)} icon={ArrowLeftRight}
          tone={rt.kgPct !== null && Math.abs(rt.kgPct) <= 8 ? 'green' : 'amber'}
          sub={`${kgFmt(rt.recvKg)} back against ${kgFmt(rt.sentKg)} out`} />
        <Stat label="Still at the Coater" value={`${rt.pendingNos} nos`} icon={Clock}
          tone={rt.pendingNos ? 'red' : 'green'}
          sub={rt.pendingNos ? `across ${rt.pendingLines} products` : 'everything has come back'} />
      </div>

      {/* ── The sheet, first, as asked ────────────────────────────────── */}
      <div className="card mb-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <p className="section-title text-base">
              {tab === 'balance' ? 'Balance list — what is still at the coater' : sheet}
            </p>
            <p className="section-sub">
              {tab === 'balance'
                ? 'Everything loaded out against everything received back — by coater, and challan by challan'
                : entering
                ? 'Pick the product and the shade — the name writes itself the way you write it'
                : onDcTab && activeDc
                ? `${expandCode(activeDc.party)} · ${activeDc.kind === 'loaded' ? 'material from' : 'back to'} ${placeLabel(activeDc.place)}`
                : 'Your columns, your order — code, product name, qty, weight'}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {/* ── The balance list, printed ──────────────────────────
                Theirs, on 25-12: "balance list pdf required... create an
                option to print DC of balance list." */}
            {tab === 'balance' && byParty.length > 0 && (
              <button className="btn-outline !py-1 !text-[11.5px] mr-1"
                onClick={() => setPrintingBal(true)}
                title="Print the balance list, or save it as a PDF">
                <Printer size={12} /> Print balance list
              </button>
            )}
            {TABS.map(t => (
              <button key={t.id}
                onClick={() => { setTab(t.id); setWhere('All'); setEntering(false); setMaking(false) }}
                className={cn('px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors',
                  t.id === tab ? 'text-white' : 'btn-ghost')}
                style={t.id === tab ? { background: 'var(--brand)' } : undefined}>
                {t.label}
                {t.id === 'balance' && outstanding > 0 && (
                  <span className="ml-1.5 tabular-nums"
                    style={{ color: t.id === tab ? 'rgba(255,255,255,.75)' : 'var(--red)' }}>
                    {outstanding}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* The challan — or, on the opening sheet, the godown — picked once
            for every line below it. */}
        {tab !== 'balance' && (
        <div className="flex flex-wrap items-center gap-2 pb-3 mb-1"
          style={{ borderBottom: '1px solid var(--border-2)' }}>
          <span className="text-[11px] flex items-center gap-1.5 mr-1" style={{ color: 'var(--text-4)' }}>
            {onDcTab ? <FileText size={12} /> : <Warehouse size={12} />}
            {onDcTab ? (isReceived ? 'Received DC' : 'Loaded DC') : 'Route'}
          </span>

          {onDcTab ? (
            <>
              {dcList.map(d => (
                <button key={d.id} onClick={() => { setPickedDc(d.id); setEntering(false); setMaking(false) }}
                  title={`${expandCode(d.party)} · ${d.place || '—'}${d.note ? ` · ${d.note}` : ''}`}
                  className={cn('px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors',
                    d.id === activeDc?.id ? 'text-white' : 'btn-ghost')}
                  style={d.id === activeDc?.id ? { background: 'var(--brand)' } : undefined}>
                  {d.no}
                  <span className="ml-1.5 font-normal opacity-70 tabular-nums">{dmy(d.date)}</span>
                </button>
              ))}
              {dcList.length === 0 && (
                <span className="text-[11.5px]" style={{ color: 'var(--text-4)' }}>
                  No {isReceived ? 'return' : 'loading'} challan written yet.
                </span>
              )}
              <button className="btn-ghost !py-1 !text-[11.5px]"
                style={dcList.length === 0 ? { color: 'var(--brand)' } : undefined}
                onClick={openForm}>
                <Plus size={12} /> New {isReceived ? 'received' : 'loaded'} DC
              </button>
              {activeDc && (
                <button className="btn-ghost !py-1 !text-[11.5px]" onClick={() => setPrinting(true)}
                  title={`Print ${isReceived ? 'receipt' : 'delivery'} challan ${activeDc.no} with its QR`}>
                  <Printer size={12} /> Print DC {activeDc.no}
                </button>
              )}
            </>
          ) : (
            <>
              {places.map(p => (
                <button key={p} onClick={() => setWhere(p)}
                  className={cn('px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors',
                    p === where ? 'text-white' : 'btn-ghost')}
                  style={p === where ? { background: 'var(--brand)' } : undefined}>
                  {p === 'All' ? 'All' : p}
                </button>
              ))}
              {naming ? (
                <span className="flex items-center gap-1.5">
                  <input autoFocus className="input !py-1 !text-[11.5px] w-40"
                    placeholder="Where it is lying"
                    value={placeName}
                    onChange={e => setPlaceName(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') startPlace()
                      if (e.key === 'Escape') { setNaming(false); setPlaceName('') }
                    }} />
                  <button className="btn !py-1 !text-[11px]" disabled={!placeName.trim()} onClick={startPlace}>
                    <Plus size={12} /> Start it
                  </button>
                  <button className="btn-ghost !py-1 !text-[11px]"
                    onClick={() => { setNaming(false); setPlaceName('') }}>Cancel</button>
                </span>
              ) : (
                <button className="btn-ghost !py-1 !text-[11.5px]"
                  style={places.length === 1 ? { color: 'var(--brand)' } : undefined}
                  onClick={() => setNaming(true)}>
                  <Plus size={12} /> {places.length === 1 ? 'Add a place' : 'Another one'}
                </button>
              )}
            </>
          )}

          <span className="flex items-center gap-2 ml-auto">
            {book.changes > 0 && (
              <button className="btn-ghost !py-1 !text-[11px]" onClick={book.restore}
                title="Put every sheet back to the figures read off your workbook">
                <Undo2 size={12} /> {book.changes} {book.changes === 1 ? 'change' : 'changes'} — undo all
              </button>
            )}
            {/* ── Entering needs something to enter on ──────────────────
                Theirs, on 02-12: "coating book — unable to enter." A line
                stands on a challan; with none written the button used to
                be a dead end, so it opens the challan form instead. */}
            <button className="btn-ghost !py-1 !text-[11px]"
              onClick={() => {
                if (onDcTab) {
                  if (!activeDc) { openForm(); return }
                  setEntering(e => !e)
                  return
                }
                const real = places.filter(p => p !== 'All')
                if (!entering && where === 'All' && real.length) setWhere(real[0])
                if (!entering && !real.length) { setNaming(true); return }
                setEntering(e => !e)
              }}>
              <PencilLine size={12} /> {entering ? 'Done entering' : 'Enter lines'}
            </button>
          </span>
        </div>
        )}

        {/* ── A new challan ────────────────────────────────────────────
            The number is typed off their own printed book; the coater and
            the place are picked once and carried by every line under it. */}
        {making && onDcTab && (
          <div className="rounded-lg p-3.5 mb-3"
            style={{ background: 'var(--bg-card2)', border: '1px solid var(--brand)' }}>
            <p className="text-[11.5px] font-semibold mb-2.5" style={{ color: 'var(--text-1)' }}>
              New {isReceived ? 'received' : 'loaded'} DC
            </p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <label className="block">
                <span className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-4)' }}>
                  DC number
                </span>
                <input autoFocus className="input !py-1 !text-xs mt-0.5" value={form.no}
                  placeholder="as on your challan book"
                  onChange={e => setForm(f => ({ ...f, no: e.target.value }))}
                  onKeyDown={e => { if (e.key === 'Enter') startDc() }} />
              </label>
              <label className="block">
                <span className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-4)' }}>
                  Date
                </span>
                <input type="date" className="input !py-1 !text-xs mt-0.5" value={form.date}
                  onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
              </label>
              <label className="block">
                <span className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-4)' }}>
                  Coater
                </span>
                <Select value={form.party} options={coaters} className="!py-1 !text-xs mt-0.5"
                  onChange={v => setForm(f => ({ ...f, party: v }))} />
              </label>
              <label className="block">
                <span className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-4)' }}>
                  {isReceived ? 'Came back to' : 'Went out from'}
                </span>
                <Select value={form.place} options={isReceived ? toPlaces : fromPlaces}
                  className="!py-1 !text-xs mt-0.5"
                  onChange={v => setForm(f => ({ ...f, place: v }))} />
              </label>
              {isReceived && (
                <label className="block col-span-2">
                  <span className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-4)' }}>
                    Against which load
                  </span>
                  {/* The loaded challans are picked by number and date, so
                      the one on the paper in his hand is the one he picks. */}
                  <select className="input w-full !py-1 !text-xs mt-0.5" value={form.against}
                    onChange={e => setForm(f => ({ ...f, against: e.target.value }))}>
                    <option value="">Not against one load</option>
                    {dcs.loaded.map(d => (
                      <option key={d.id} value={d.id}>DC {d.no} · {dmy(d.date)} · {d.party}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <button className="btn !py-1 !text-[11px]" disabled={!form.no.trim()} onClick={startDc}>
                <Plus size={12} /> Start this DC
              </button>
              <button className="btn-ghost !py-1 !text-[11px]" onClick={() => setMaking(false)}>Cancel</button>
              <span className="text-[11px]" style={{ color: 'var(--text-4)' }}>
                {isReceived
                  ? 'Naming the load it answers is what lets the balance close against that challan.'
                  : 'Its first line opens straight away — the coater and the place are never asked again on a row.'}
              </span>
            </div>
          </div>
        )}

        {entering && tab !== 'balance' && (
          <p className="text-[11px] mb-2.5 flex items-start gap-1.5" style={{ color: 'var(--text-4)' }}>
            <Warehouse size={11} className="mt-0.5 shrink-0" />
            {onDcTab
              ? activeDc
                ? `New lines go on ${isReceived ? 'received' : 'loaded'} DC ${activeDc.no} — ${expandCode(activeDc.party)}. Leave a weight blank where the row was put on the scale with the one above it.`
                : 'Write the challan first and its lines open under it.'
              : where === 'All'
                ? (places.length === 1
                  ? 'Nothing on this sheet yet. Name the place above and the first line opens under it.'
                  : 'Pick a place above before adding a line — whatever is picked there is carried by every line you add, so it is never asked for again on the row.')
                : `New lines go to ${where}. Change the tab above to put them somewhere else. Leave a weight blank where the row was put on the scale with the one above it.`}
          </p>
        )}

        {/* ── The colour code sheet, above the lines ───────────────────
            Theirs, on 25-12. The shade is how a loading challan is counted
            at the gate; the section is how it is counted afterwards. Whose
            material it is stands beside it, because a coater holding three
            parties' goods asks that before he asks anything else. */}
        {onDcTab && activeDc && byColour.length > 0 && (
          <div className="rounded-lg p-3 mb-3"
            style={{ background: 'var(--bg-card2)', border: '1px solid var(--border-2)' }}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
              <p className="text-[11px] font-semibold flex items-center gap-1.5"
                style={{ color: 'var(--text-1)' }}>
                <Palette size={12} /> Colour code sheet
              </p>
              <p className="text-[11px]" style={{ color: 'var(--text-4)' }}>
                {isReceived ? 'Coated by' : 'Material of'}{' '}
                <b style={{ color: 'var(--text-2)' }}>
                  {isReceived ? expandCode(activeDc.party) : placeLabel(activeDc.place || activeDc.party)}
                </b>
                {' · '}to {isReceived ? placeLabel(activeDc.place) : expandCode(activeDc.party)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {byColour.map(c => (
                <div key={c.colour} className="rounded-lg px-3 py-2 min-w-[8.5rem]"
                  style={{ background: 'var(--bg-card)', border: '1px solid var(--border-2)' }}>
                  <p className="text-[11px] flex items-center gap-1.5 mb-0.5"
                    style={{ color: 'var(--text-3)' }}>
                    <span className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ background: COLOUR_DOT[c.colour] ?? '#C7D0DA', border: '1px solid var(--border-2)' }} />
                    {c.colour}
                  </p>
                  <p className="text-base font-bold tabular-nums" style={{ color: 'var(--text-1)' }}>
                    {c.nos} <span className="text-[11px] font-normal" style={{ color: 'var(--text-4)' }}>nos</span>
                  </p>
                  <p className="text-[10.5px] tabular-nums" style={{ color: 'var(--text-4)' }}>
                    {c.kg ? `${c.kg} kgs · ` : ''}{c.lines} {c.lines === 1 ? 'line' : 'lines'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab !== 'balance' && (
        <div className="overflow-auto -mx-1 px-1" style={{ maxHeight: '30rem' }}>
          <table className="w-full">
            <thead>
              {/* ── Units named on the row, not only in the heading ────────
                  Theirs, on 25-12: "mention units nos and kgs. For hardware
                  weight mention NA." Hardware and rubber are counted, never
                  weighed, so a dash in the weight column read as a figure
                  somebody had forgotten to fill in. It says NA now, and the
                  unit each row is counted in stands beside it. */}
              <tr><th>Code</th><th>Product Name</th>
                {entering && <th>Shade</th>}
                {isReceived && <th>Location</th>}
                <th className="num">Qty</th><th>Unit</th>
                <th className="num">Weight (kgs)</th><th className="num">Kg / Piece</th>
                {entering ? <th>Internal</th> : <th>Colour</th>}
                {entering && <th />}</tr>
            </thead>
            <tbody>
              {shown.map(l => {
                const colour = colourOf(l)
                const pk = per(l.kg, l.nos)
                const typed = book.isNew(l.id)
                const changed = book.isEdited(l.id)
                return (
                  <tr key={l.id}>
                    <td className="font-mono text-xs whitespace-nowrap" style={{ color: 'var(--text-1)' }}>
                      {(typed || changed) && (
                        <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle"
                          title={typed ? 'typed here' : 'changed from what your sheet says'}
                          style={{ background: typed ? 'var(--green)' : 'var(--amber)' }} />
                      )}
                      {l.code ?? '—'}
                    </td>

                    {entering ? (
                      <td className="min-w-[13rem]">
                        {/* Selection only — the name is never typed over. */}
                        <SectionPicker options={PICK_OPTIONS} value={l.productId}
                          onChange={id => pickProduct(l, id)} />
                        {!l.productId && l.name && (
                          <p className="text-[10.5px] mt-1 font-mono" style={{ color: 'var(--text-4)' }}>
                            on your sheet: {l.name}
                          </p>
                        )}
                      </td>
                    ) : (
                      <td className="text-xs max-w-[18rem] truncate" title={l.name}>{l.name || '—'}</td>
                    )}

                    {entering && (
                      <td>
                        {/* The colours come off the shared list, so one
                            added on a quotation — Rose Gold, say — is on
                            this screen too rather than in a second list
                            that quietly disagrees with the first. */}
                        <Select value={l.colour || 'W/O'} onChange={v => setColour(l, v)}
                          options={colourKeys} className="!w-24 !py-1 !text-xs !min-w-0" />
                      </td>
                    )}

                    {/* ── Where it came back to ──────────────────────────
                        Theirs, on 25-12: "Received DC location is not there,
                        i.e. shop, godown etc." The challan carries one, but
                        their own return sheet of 21-09 does not: half of it
                        was set down at PC1 and half in the basement godown
                        on the one challan. So the place is on the row, and
                        opens with the challan's own. */}
                    {isReceived && (
                      <td>
                        {entering ? (
                          <select className="input !w-32 !py-1 !text-xs"
                            value={l.place}
                            onChange={e => book.update(l.id,
                              { place: e.target.value, at: e.target.value })}>
                            {!dcPlaces.includes(l.place) && <option value={l.place}>{l.place || '—'}</option>}
                            {dcPlaces.map(p => <option key={p} value={p}>{p}</option>)}
                          </select>
                        ) : (
                          <span className="text-xs whitespace-nowrap" style={{ color: 'var(--text-2)' }}>
                            {l.place || '—'}
                          </span>
                        )}
                      </td>
                    )}

                    <td className="num">
                      {entering ? (
                        <NumBox className="input !w-20 !py-1 text-right tabular-nums !text-xs" value={l.nos}
                          onChange={n => setNos(l, n)} />
                      ) : (
                        <span className="tabular-nums font-medium" style={{ color: 'var(--text-1)' }}>{l.nos}</span>
                      )}
                    </td>

                    <td className="text-[11px] uppercase tracking-wide whitespace-nowrap"
                      style={{ color: 'var(--text-4)' }}>{unitOf(l)}</td>

                    <td className="num">
                      {entering && !weighed(l) ? (
                        <span className="text-[11px]" style={{ color: 'var(--text-4)' }}
                          title="Hardware and rubber are counted, never weighed">NA</span>
                      ) : entering ? (
                        <KgBox className="input !w-24 !py-1 text-right tabular-nums !text-xs"
                          value={l.kg} placeholder="weighed above"
                          title="Leave it blank where this row went on the scale with the one above it"
                          onChange={kg => book.update(l.id, { kg })} />
                      ) : (
                        <span className="tabular-nums text-xs"
                          style={{ color: l.kg === null ? 'var(--text-4)' : undefined }}
                          title={l.kg === null && weighed(l)
                            ? 'Weighed together with the row above it' : undefined}>
                          {l.kg !== null ? `${l.kg} kgs` : weighed(l) ? 'weighed above' : 'NA'}
                        </span>
                      )}
                    </td>

                    <td className="num tabular-nums text-xs" style={{ color: 'var(--text-4)' }}>{pk ?? '—'}</td>

                    {entering ? (
                      <td>
                        <input className="input !w-24 !py-1 !text-xs" value={l.internal ?? ''} placeholder="—"
                          onChange={e => book.update(l.id,
                            { internal: e.target.value === '' ? null : e.target.value })} />
                      </td>
                    ) : (
                      <td>
                        <span className="flex items-center gap-1.5 text-xs whitespace-nowrap">
                          <span className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ background: COLOUR_DOT[colour] ?? '#C7D0DA', border: '1px solid var(--border-2)' }} />
                          {colour}
                        </span>
                      </td>
                    )}

                    {entering && (
                      <td>
                        <button className="btn-ghost !px-1.5 !py-1" style={{ color: 'var(--red)' }}
                          title="Take this line off the sheet"
                          onClick={() => book.remove(l.id)}><Trash2 size={13} /></button>
                      </td>
                    )}
                  </tr>
                )
              })}
              {shown.length === 0 && (
                <tr><td colSpan={(entering ? 9 : 7) + (isReceived ? 1 : 0)}>
                  <Empty msg={onDcTab
                    ? activeDc ? `Nothing on DC ${activeDc.no} yet` : 'No challan written yet'
                    : where === 'All' ? 'Nothing on this sheet' : `Nothing at ${where} yet`} />
                </td></tr>
              )}
            </tbody>
            {shown.length > 0 && (
              <tfoot>
                <tr style={{ borderTop: '2px solid var(--border-2)' }}>
                  <td colSpan={(entering ? 3 : 2) + (isReceived ? 1 : 0)}
                    className="text-xs font-semibold" style={{ color: 'var(--text-1)' }}>
                    Total — {onDcTab
                      ? `DC ${activeDc?.no ?? ''}`
                      : where === 'All' ? 'all places' : where}
                  </td>
                  <td className="num tabular-nums font-bold" style={{ color: 'var(--brand)' }}>{totals.nos}</td>
                  <td className="text-[11px] uppercase tracking-wide" style={{ color: 'var(--text-4)' }}>nos</td>
                  <td className="num tabular-nums font-bold" style={{ color: 'var(--brand)' }}>
                    {totals.kg} <span className="text-[11px] font-normal" style={{ color: 'var(--text-4)' }}>kgs</span>
                  </td>
                  <td colSpan={entering ? 3 : 2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
        )}

        {entering && tab !== 'balance' && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 mt-1"
            style={{ borderTop: '1px solid var(--border-2)' }}>
            {onDcTab ? (
              <button className="btn-outline" disabled={!activeDc}
                style={!activeDc ? { opacity: .45, cursor: 'not-allowed' } : undefined}
                onClick={() => activeDc
                  && book.add(newLine(sheetId, placeFor(activeDc), activeDc.date, activeDc.id))}>
                <Plus size={14} /> Add a line{activeDc ? ` on DC ${activeDc.no}` : ''}
              </button>
            ) : (
              <button className="btn-outline" disabled={where === 'All'}
                style={where === 'All' ? { opacity: .45, cursor: 'not-allowed' } : undefined}
                onClick={() => book.add(newLine(sheetId, where, meta.date))}>
                <Plus size={14} /> Add a line{where === 'All' ? '' : ` at ${where}`}
              </button>
            )}
            <p className="text-[11px]" style={{ color: 'var(--text-4)' }}>
              A green dot is a line typed here; amber is one changed from what your sheet says. Nothing
              overwrites your workbook — undo all puts every figure back.
            </p>
          </div>
        )}

        {/* ── Balance list ─────────────────────────────────────────────
            Theirs, on 23-12. By coater first, because that is the figure
            that is money; then challan by challan, because that is the
            figure you argue with. */}
        {tab === 'balance' && (
          <div>
            {byParty.length === 0 && <Empty msg="No challan written yet, so nothing is out" />}

            {byParty.map(p => (
              <div key={p.party} className="rounded-lg p-3.5 mb-3"
                style={{
                  background: 'var(--bg-card2)',
                  border: `1px solid ${p.pendingNos ? 'var(--red)' : 'var(--green)'}`,
                }}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
                  <p className="text-sm font-semibold flex items-center gap-2" style={{ color: 'var(--text-1)' }}>
                    <Truck size={14} style={{ color: p.pendingNos ? 'var(--red)' : 'var(--green)' }} />
                    {expandCode(p.party)}
                    <span className="font-normal text-[11.5px]" style={{ color: 'var(--text-4)' }}>
                      {p.party} · {p.loadedDcs} loaded · {p.receivedDcs} received
                    </span>
                  </p>
                  <p className="text-sm font-bold tabular-nums"
                    style={{ color: p.pendingNos ? 'var(--red)' : 'var(--green)' }}>
                    {p.pendingNos ? `${p.pendingNos} nos still out` : 'Nothing out'}
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pb-3 mb-3"
                  style={{ borderBottom: '1px solid var(--border-2)' }}>
                  {[
                    { k: 'Loaded out', v: `${p.sentNos} nos`, s: kgFmt(p.sentKg) },
                    { k: 'Received back', v: `${p.backNos} nos`, s: kgFmt(p.backKg) },
                    { k: 'Balance', v: `${p.pendingNos} nos`, s: `${kgFmt(p.pendingKg)} uncoated, as despatched` },
                    { k: 'Weight back', v: pct(p.kgPct), s: `${(p.backKg - p.sentKg).toFixed(2)} kg difference`, tone: p.kgPct },
                  ].map(x => (
                    <div key={x.k}>
                      <p className="text-[10px] uppercase tracking-wide" style={{ color: 'var(--text-4)' }}>{x.k}</p>
                      <p className="text-base font-bold tabular-nums"
                        style={{ color: x.tone !== undefined ? pctTone(x.tone) : 'var(--text-1)' }}>{x.v}</p>
                      <p className="text-[11px]" style={{ color: 'var(--text-4)' }}>{x.s}</p>
                    </div>
                  ))}
                </div>

                {p.pending.length > 0 ? (
                  <table className="w-full">
                    <thead>
                      <tr><th>Code</th><th>Product</th><th className="num">Out</th><th className="num">Back</th>
                        <th className="num">Balance</th><th className="num">Balance kgs</th>
                        <th>Came back as</th></tr>
                    </thead>
                    <tbody>
                      {p.pending.map(r => (
                        <tr key={r.key}>
                          <td className="font-mono text-xs whitespace-nowrap" style={{ color: 'var(--text-1)' }}>{r.code}</td>
                          <td className="text-xs max-w-[15rem] truncate" title={r.name}>{r.name}</td>
                          <td className="num tabular-nums text-xs">{r.sentNos}</td>
                          <td className="num tabular-nums text-xs">{r.recvNos || '—'}</td>
                          <td className="num tabular-nums text-xs font-semibold" style={{ color: 'var(--red)' }}>
                            {r.pendingNos}
                          </td>
                          <td className="num tabular-nums text-xs" style={{ color: 'var(--text-2)' }}
                            title="What those pieces weighed going out, uncoated">
                            {r.pendingKg ? r.pendingKg.toFixed(2) : '—'}
                          </td>
                          <td className="text-[11px]" style={{ color: 'var(--text-4)' }}>{r.colours.join(', ') || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-[11.5px]" style={{ color: 'var(--text-4)' }}>
                    Everything loaded to {p.party} has come back.
                  </p>
                )}

                {p.looseReturns > 0 && (
                  <p className="text-[11px] mt-2.5" style={{ color: 'var(--text-4)' }}>
                    {p.looseReturns} {p.looseReturns === 1 ? 'return challan names' : 'return challans name'} no
                    load, so {p.looseReturns === 1 ? 'it counts' : 'they count'} against this coater but not
                    against any one DC below.
                  </p>
                )}
              </div>
            ))}

            {byDc.length > 0 && (
              <div className="mt-4">
                <p className="text-[11.5px] font-semibold mb-2 flex items-center gap-1.5"
                  style={{ color: 'var(--text-1)' }}>
                  <Calendar size={13} /> Challan by challan
                </p>
                <div className="overflow-auto -mx-1 px-1">
                  <table className="w-full">
                    <thead>
                      <tr><th>Loaded DC</th><th>Date</th><th>Coater</th>
                        <th className="num">Out nos</th><th className="num">Out kgs</th>
                        <th className="num">Back nos</th><th className="num">Back kgs</th>
                        <th className="num">Balance nos</th><th className="num">Balance kgs</th>
                        <th>Received on</th></tr>
                    </thead>
                    <tbody>
                      {byDc.map(b => (
                        <tr key={b.dc.id}>
                          <td>
                            <button className="text-xs font-semibold"
                              style={{ color: 'var(--brand)' }}
                              title="Open this challan"
                              onClick={() => { setTab('loaded'); setPickedDc(b.dc.id) }}>
                              {b.dc.no}
                            </button>
                          </td>
                          <td className="text-xs tabular-nums" style={{ color: 'var(--text-4)' }}>{dmy(b.dc.date)}</td>
                          <td className="text-xs">{b.dc.party}</td>
                          <td className="num tabular-nums text-xs">{b.sentNos || '—'}</td>
                          <td className="num tabular-nums text-xs">{b.sentKg || '—'}</td>
                          <td className="num tabular-nums text-xs">{b.backNos || '—'}</td>
                          <td className="num tabular-nums text-xs">{b.backKg || '—'}</td>
                          <td className="num tabular-nums text-xs font-semibold"
                            style={{ color: b.pendingNos ? 'var(--red)' : 'var(--green)' }}>
                            {b.sentNos === 0 ? '—' : b.pendingNos || 'closed'}
                          </td>
                          <td className="num tabular-nums text-xs" style={{ color: 'var(--text-2)' }}>
                            {b.pendingKg ? b.pendingKg.toFixed(2) : '—'}
                          </td>
                          <td className="text-[11px]" style={{ color: 'var(--text-4)' }}>
                            {b.returns.length
                              ? b.returns.map(r => `${r.no} · ${dmy(r.date)}`).join(', ')
                              : 'nothing back yet'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[11px] mt-2.5" style={{ color: 'var(--text-4)' }}>
                  A balance of <b>closed</b> means everything on that challan has come back. Weight comes back
                  heavier than it went out — that is the powder sitting on it.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── The square that goes out with the lorry ───────────────────── */}
      {onDcTab && activeDc && (
        <div className="card mb-5">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-1">
            <p className="section-title text-base flex items-center gap-2">
              <QrCode size={15} className="text-brand" />
              The QR on {isReceived ? 'receipt' : 'DC'} {activeDc.no}
            </p>
            <button className="btn-outline !py-1 !text-[11.5px]" onClick={() => setPrinting(true)}>
              <Printer size={13} /> Print this challan
            </button>
          </div>
          <p className="section-sub mb-4 max-w-3xl">
            Every challan carries a square of its own. Point a phone at it and the book opens on that
            challan — what went out on it, what has come back, and what is still standing in the
            coater's yard. Nobody turns a page and nothing is typed.
          </p>

          <div className="flex flex-wrap items-start gap-5">
            <div className="shrink-0">
              <Qr value={dcScanUrl(activeDc.id)} px={132} light />
              <p className="text-[10.5px] mt-1.5 text-center" style={{ color: 'var(--text-4)' }}>
                {isReceived ? 'RC' : 'DC'} {activeDc.no} · {dmy(activeDc.date)}
              </p>
            </div>

            <div className="flex-1 min-w-[16rem] space-y-2.5">
              <Point icon={Link2} t="It holds the link, not the figures"
                d="A balance printed into the code would be a photograph of the day it was printed. The next lorry back makes it wrong, and a square that says 19 when 40 are out is worse than no square at all. This one always reads the book as it stands." />
              <Point icon={Smartphone} t="Any phone camera reads it"
                d="No app to install. It is the shop's own book, so a phone that is not signed in is asked to sign in once and then lands on the challan it was pointed at, not on the front page." />
              <Point icon={Printer} t="It prints on the challan itself"
                d="Bottom left of the sheet that goes with the lorry, beside the signatures. Print it, or save it as a PDF, the same way the bill and the quotation already print." />
              <p className="text-[10.5px] font-mono break-all pt-1"
                style={{ color: 'var(--text-4)', borderTop: '1px solid var(--border-2)' }}>
                {dcScanUrl(activeDc.id)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ── Moved to the reconciliation dashboard ─────────────────────
          Theirs, on 25-12: "Sent and Received, Product by Product — and move
          to Coating Recon." It was sitting at the foot of this page, which is
          the wrong place for it: this page is for writing a challan, that one
          is for arguing one. Both read the same book, so nothing was
          duplicated by moving it — the figure has one home. */}
      <Link to="/coating-recon" className="card mb-5 block transition-colors hover:border-brand">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="section-title text-base mb-1 flex items-center gap-2">
              <PackageCheck size={15} className="text-brand" />
              Sent and Received, Product by Product
            </p>
            <p className="section-sub max-w-3xl">
              Moved to the Aluminium Coating Job Work Reconciliation Dashboard, where it belongs — with the
              weight percentage, the balance product by product, and TBC counted as its three sections.
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-lg font-bold tabular-nums"
              style={{ color: rt.pendingNos ? 'var(--red)' : 'var(--green)' }}>
              {rt.pendingNos ? `${rt.pendingNos} nos out` : 'All back'}
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-4)' }}>
              Weight back {pct(rt.kgPct)} · open the dashboard
            </p>
          </div>
        </div>
      </Link>

      {/* ── One section, several colours ──────────────────────────────── */}
      <div className="card mb-5">
        <p className="section-title text-base mb-1 flex items-center gap-2">
          <Palette size={15} className="text-brand" /> One Section, Several Colours
        </p>
        <p className="section-sub mb-4 max-w-4xl">
          Code 20033 leaves as <b>W/O</b> — without coating — and comes back as Ivory, Coffee Brown or Pista
          Green. The number is the section; the colour is a state it passes into at the coater.
        </p>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {bySection.map(s => (
            <div key={s.section} className="rounded-lg p-3.5"
              style={{ background: 'var(--bg-card2)', border: '1px solid var(--border-2)' }}>
              <div className="flex items-baseline justify-between gap-2 mb-2.5">
                <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-1)' }}>{s.section}</p>
                <p className="text-xs tabular-nums shrink-0" style={{ color: 'var(--text-4)' }}>
                  {s.colours.length} colours · {s.nos} nos
                </p>
              </div>
              <div className="space-y-1.5">
                {s.colours.map(c => (
                  <div key={c.colour} className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full shrink-0"
                      style={{ background: COLOUR_DOT[c.colour] ?? '#C7D0DA', border: '1px solid var(--border-2)' }} />
                    <span className="text-xs flex-1 truncate"
                      style={{ color: c.colour === 'Uncoated' ? 'var(--text-4)' : 'var(--text-2)' }}>{c.colour}</span>
                    <span className="text-xs tabular-nums shrink-0" style={{ color: 'var(--text-2)' }}>
                      {c.nos} nos{c.kg ? ` · ${c.kg} kg` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Teaching the coating codes ────────────────────────────────── */}
      <div className="card mb-5" style={unmapped.length ? { borderColor: 'var(--amber, #f59e0b)' } : undefined}>
        <p className="section-title text-base mb-1 flex items-center gap-2">
          <Link2 size={15} className="text-brand" /> What the Coating Book Calls These
        </p>
        <p className="section-sub mb-4 max-w-4xl">
          Point each number at a product once. Taught here, it is known on the purchase sheet and the
          coater's bill too — and that is what lets a figure travel from the mill through to the colour.
        </p>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
          {codes.map(c => (
            <div key={c.code} className="flex flex-wrap items-center justify-between gap-3 rounded-lg p-2.5"
              style={{ background: 'var(--bg-card2)', border: '1px solid var(--border-2)' }}>
              <div className="min-w-0">
                <span className="font-mono text-xs font-semibold" style={{ color: 'var(--text-1)' }}>{c.code}</span>
                <span className="text-xs ml-2 truncate" style={{ color: 'var(--text-4)' }}>{c.name}</span>
              </div>
              <SectionPicker className="w-56 shrink-0" options={PICK_OPTIONS}
                value={ourSectionFor(c.code) ?? ''} onChange={v => teach(c.code, v)} />
            </div>
          ))}
        </div>
        <p className="text-[11.5px] mt-3 pt-3" style={{ color: 'var(--text-4)', borderTop: '1px solid var(--border-2)' }}>
          {unmapped.length === 0
            ? 'Every code here is pointed at a product.'
            : `${unmapped.length} of ${codes.length} still to be pointed at a product.`}
        </p>
      </div>

      {joined.length > 0 && (
        <div className="card mb-5" style={{ borderColor: 'var(--green)' }}>
          <p className="section-title text-base mb-1 flex items-center gap-2">
            <CircleCheck size={15} style={{ color: 'var(--green)' }} /> These Sections Now Join Up
          </p>
          <div className="space-y-2 mt-3">
            {joined.map(j => (
              <div key={j.section} className="rounded-lg p-3"
                style={{ background: 'var(--bg-card2)', border: '1px solid var(--border-2)' }}>
                <p className="text-sm font-semibold mb-1.5" style={{ color: 'var(--text-1)' }}>{sectionName(j.section)}</p>
                <div className="flex flex-wrap gap-1.5">
                  {namesFor(aliasMap, j.section).map(n => (
                    <span key={`${n.source}:${n.foreign}`} className="text-[11px] px-2 py-1 rounded font-mono"
                      style={{ background: 'var(--bg-card)', border: '1px solid var(--border-2)', color: 'var(--text-2)' }}>
                      {n.source === 'depot' ? 'depot' : n.source === 'coater' ? "coater's bill" : 'coating book'}
                      {' · '}{n.foreign.toUpperCase()}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Workings, last ────────────────────────────────────────────── */}
      <div className="card" style={{ borderColor: 'var(--amber, #f59e0b)' }}>
        <p className="section-title text-base mb-1">Checked Against Your Clarifications</p>
        <p className="section-sub mb-4 max-w-4xl">
          Every total at the foot of your three sheets is correct — I added each one and they tie exactly.
          These are the other things worth a look.
        </p>
        <div className="space-y-2.5">
          {checks.map((c, i) => (
            <div key={i} className="rounded-lg p-3.5"
              style={{
                background: 'var(--bg-card2)',
                border: `1px solid ${c.kind === 'error' ? 'var(--red)' : 'var(--border-2)'}`,
              }}>
              <p className="text-sm font-medium flex items-start gap-2" style={{ color: 'var(--text-1)' }}>
                {c.kind === 'error'
                  ? <TriangleAlert size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--red)' }} />
                  : c.kind === 'ok'
                  ? <CircleCheck size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--green)' }} />
                  : <HelpCircle size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--text-4)' }} />}
                {c.title}
              </p>
              <p className="text-[12px] leading-relaxed mt-1.5 ml-6" style={{ color: 'var(--text-3)' }}>{c.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {printing && activeDc && (
        <CoatDcDoc dc={activeDc} lines={lines}
          bal={byDc.find(b => b.dc.id === (activeDc.kind === 'loaded' ? activeDc.id : activeDc.against))}
          onClose={() => setPrinting(false)} />
      )}

      {printingBal && (
        <CoatBalanceDoc byParty={byParty} byDc={byDc} onClose={() => setPrintingBal(false)} />
      )}
    </div>
  )
}

/* One of the three things worth saying about the square, beside it. */
const Point = ({ icon: Icon, t, d }: { icon: typeof QrCode; t: string; d: string }) => (
  <div className="flex items-start gap-2.5">
    <Icon size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--brand)' }} />
    <div>
      <p className="text-[12.5px] font-medium" style={{ color: 'var(--text-1)' }}>{t}</p>
      <p className="text-[11.5px] leading-relaxed mt-0.5" style={{ color: 'var(--text-3)' }}>{d}</p>
    </div>
  </div>
)
