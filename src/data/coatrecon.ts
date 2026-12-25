/* ── What went to the coater against what came back ────────────────────────
   Asked for on 20-11-2026, in their words:

     "In the coating book only, it should mention how much percentage excess
      you have received. If you sent 800 kgs and you receive 900 kgs, you have
      to mention it as +10%. And if I have not received something, it should
      mention that — what item, of which quantity, is pending."

   Two things make this harder than subtracting one column from another.

   A section goes out in one colour and comes back in three: 20033 leaves as
   W/O and returns as IVORY, CB and PGG. Matching on the printed name would
   never close. It is matched on the product instead — the number is the
   section, the colour is a state — which is the rule they gave us.

   And a blank weight is not a missing one. Two or three colours of the same
   section go on the scale together and the figure is written against the
   first of them. So the weights are added as written and the blanks left
   alone; adding a nought for them would be right, and counting them twice
   would not.                                                               */

import { LOADED, RECEIVED, isTbc, isHardware, isRubber, type CoatLine } from './coatbook'
import { masterIdOf, baseName, baseCode, productById, feetOf, MASTER } from './productmaster'


/* ── TBC is three sections, so it is counted as three ──────────────────────
   Theirs, on 25-12-2026:

     "TBC is not yet grouped. T = Door Top, B = Door Bottom, C = Door Center,
      and also it's cut into 3'/4'/6'/8'. While calculating % increase also it
      should take appropriately. Therefore all 3 codes should be mentioned."

   Left as it stands a TBC line matches nothing. The three sections went to
   the coater under their own codes -- 19539, 19529, 20042 -- and came back
   clubbed under a name the master has never heard of, so the top, the bottom
   and the centre all read as still at the coater while the TBC read as stock
   that came back without going out. Both halves of that are wrong and they
   cancel to a percentage that means nothing.

   Expanded into its three parts it closes. A TBC line of one is one door's
   worth: one top, one bottom, one centre.

   The weight is split the way their own opening sheet weighs the parts --
   2.30 kg a top, 3.76 a bottom, 2.25 a centre -- and not into equal thirds,
   which would put a kilo and a half of the bottom onto the other two and
   throw every percentage beside them.

   The length is read off the line itself, so TBC 8' looks for the three
   parts at 8' and only falls back to the codes their book carries where the
   master does not hold that length.                                       */

const TBC_PARTS_BY_NAME = [
  { part: 'Door Top',    re: /^DOOR\s+TOP\b/i,            fallback: '19539' },
  { part: 'Door Bottom', re: /^DOOR\s+BOTTOM\b/i,         fallback: '19529' },
  { part: 'Door Centre', re: /^DOOR\s+(CENTER|CENTRE)\b/i, fallback: '20042' },
]

export interface TbcPart {
  part: string
  id: string
  code: string
  name: string
  kgPerPiece: number | null
}

/** The three sections a TBC line of this length actually is. */
export function tbcPartsAt(lengthFt: number): TbcPart[] {
  return TBC_PARTS_BY_NAME.map(({ part, re, fallback }) => {
    const hits = MASTER.filter(m => re.test(m.name))
    /* The part at this very length, else the part at any length -- a door
       centre is written with no length on their sheet at all. */
    const m = hits.find(h => h.lengthFt === lengthFt)
      ?? hits.find(h => h.lengthFt === 0)
      ?? hits.find(h => h.code === fallback)
      ?? hits[0]
    return {
      part,
      id: m?.id ?? fallback,
      code: m?.code ?? fallback,
      name: m?.name ?? part,
      kgPerPiece: m?.kgPerPiece ?? null,
    }
  })
}

/**
 * Every TBC line read as the three lines it stands for.
 *
 * Anything that is not TBC is handed back untouched, so this can be put in
 * front of the reconciliation without changing what it does to the rest of
 * the book.
 */
export function splitTbcLine(l: CoatLine): CoatLine[] {
  const parts = tbcPartsAt(feetOf(l.name))
  /* Their own weights decide the split; where the master does not carry one
     the parts share the figure equally, which is the only other division the
     paper supports. */
  const known = parts.map(p => p.kgPerPiece ?? 0)
  const totalStd = known.reduce((a, b) => a + b, 0)
  const share = (i: number) => totalStd > 0 ? known[i] / totalStd : 1 / parts.length
  /* The shade stays in front of the name, the way they write it. */
  const shade = (l.name.match(/^(W\/O|IVORY|WHITE|BLACK|CB|PGG)\b/i)?.[1] ?? '').toUpperCase()

  return parts.map((p, i) => ({
    ...l,
    code: p.code,
    name: `${shade} ${p.name}`.trim(),
    nos: l.nos,
    kg: l.kg === null ? null : +(l.kg * share(i)).toFixed(3),
  }))
}

/**
 * Every TBC line read as the three lines it stands for.
 *
 * Anything that is not TBC is handed back untouched, so this can be put in
 * front of anything that reads the book without changing what it sees of the
 * rest of it.
 */
export function expandTbc(lines: CoatLine[]): CoatLine[] {
  return lines.flatMap(l => isTbc(l) ? splitTbcLine(l) : [l])
}

export interface ReconRow {
  key: string
  code: string
  name: string
  sentNos: number
  sentKg: number
  recvNos: number
  recvKg: number
  /** still at the coater — pieces out that have not come back */
  pendingNos: number
  /* ── What the balance weighs ───────────────────────────────────────────
     Theirs, on 25-12: "weight also required for balance material." The
     balance cannot be weight out less weight back: material comes back
     heavier than it went, so that subtraction reads as a shortage even on a
     load that has closed. It is the pieces still out at the weight they went
     out at -- uncoated, which is what is actually standing in the yard. */
  pendingKg: number
  /** came back beyond what went out, which usually means older stock with it */
  extraNos: number
  /** weight back against weight out, as a percentage; null where nothing went */
  kgPct: number | null
  /** the colours it came back in */
  colours: string[]
  /** true where part of this row's weight comes out of a shared weighment,
      so the percentage beside it is indicative and not a measurement */
  sharedWeighment: boolean
}

interface Side { nos: number; kg: number; colours: Set<string>; shared: boolean }

/* ── Giving a shared weighment back to the rows it covers ──────────────────
   Their style: two or three colours of one section go on the scale together
   and the figure is written against the first of them. Read row by row that
   makes the first line heavy and the rest weightless, which is how 20034 at
   16' SG came out thirty-six per cent short of what went out — six of its
   pieces were on the scale with the DG line above and their weight was
   written there.

   There is no way to recover the true split from the paper, so the weighment
   is divided across its rows by piece count. That is the one division that
   assumes nothing beyond what is already written. It is not exact where the
   rows are different sections, so every row that leans on one is marked and
   the page says so rather than letting the percentage pass for a measurement.
*/
function apportion(lines: CoatLine[]): Map<CoatLine, { kg: number; shared: boolean }> {
  const out = new Map<CoatLine, { kg: number; shared: boolean }>()
  let group: CoatLine[] = []

  const close = () => {
    if (group.length === 0) return
    const kg = group[0].kg ?? 0
    const nos = group.reduce((a, l) => a + l.nos, 0)
    const shared = group.length > 1
    for (const l of group) {
      out.set(l, {
        kg: nos > 0 ? +(kg * (l.nos / nos)).toFixed(3) : (l === group[0] ? kg : 0),
        shared,
      })
    }
    group = []
  }

  for (const l of lines) {
    /* Hardware and rubber are counted, never weighed — they break no group
       and join none. */
    if (isHardware(l) || isRubber(l)) { out.set(l, { kg: 0, shared: false }); continue }
    if (l.kg !== null) { close(); group = [l] }
    else if (group.length) group.push(l)
    else out.set(l, { kg: 0, shared: false })
  }
  close()
  return out
}

/* A line that is not in the master still has to be counted, so it falls back
   to its own code and name rather than being quietly dropped. */
const keyOf = (l: CoatLine) =>
  masterIdOf(l) ?? `${baseCode(l.code) || 'NC'}|${baseName(l.name).toUpperCase()}`

/* ── The book as the reconciliation has to read it ────────────────────────
   Two corrections to their paper, in this order and not the other way about.

   First every shared weighment is given back to the rows it covers, because
   the figure written against the first of three colours covers all three.
   Then every TBC line is read as its three sections. That order matters: the
   19.1 kg on the PGG TBC row covers the CB TBC row underneath it as well, so
   it has to be shared out while the two rows are still TBC rows. Split into
   six part-rows first and the blank one would attach itself to whatever
   happened to sit above it.                                               */
interface Prepared { lines: CoatLine[]; shared: Set<CoatLine> }

function prepare(lines: CoatLine[]): Prepared {
  const share = apportion(lines)
  const out: CoatLine[] = []
  const shared = new Set<CoatLine>()
  for (const l of lines) {
    const a = share.get(l) ?? { kg: 0, shared: false }
    const resolved: CoatLine = { ...l, kg: a.kg }
    for (const piece of isTbc(l) ? splitTbcLine(resolved) : [resolved]) {
      out.push(piece)
      if (a.shared) shared.add(piece)
    }
  }
  return { lines: out, shared }
}

function tally(p: Prepared) {
  const m = new Map<string, Side>()
  for (const l of p.lines) {
    const k = keyOf(l)
    const s = m.get(k) ?? { nos: 0, kg: 0, colours: new Set<string>(), shared: false }
    s.nos += l.nos
    s.kg = +(s.kg + (l.kg ?? 0)).toFixed(2)
    if (p.shared.has(l)) s.shared = true
    m.set(k, s)
  }
  return m
}

/**
 * Sent against received.
 *
 * Takes the lines rather than reading the sheets directly, so a row typed
 * into the coating book moves the pending figure the moment it is entered.
 * Called with nothing it falls back to their paper, which is what a page
 * showing the sheets as they arrived should see.
 */
export function reconcile(
  loadedLines: CoatLine[] = LOADED,
  receivedLines: CoatLine[] = RECEIVED,
): ReconRow[] {
  const sent = prepare(loadedLines)
  const came = prepare(receivedLines)
  const out = tally(sent)
  const back = tally(came)

  /* The colours a thing came back in are read off the received sheet. */
  for (const l of came.lines) {
    const p = productById(masterIdOf(l) ?? '')
    const s = back.get(keyOf(l))
    if (s && p) for (const c of p.colours) if (c !== 'Uncoated') s.colours.add(c)
  }

  const names = new Map<string, { code: string; name: string }>()
  for (const l of [...sent.lines, ...came.lines]) {
    const k = keyOf(l)
    if (names.has(k)) continue
    const p = productById(masterIdOf(l) ?? '')
    names.set(k, { code: p?.code || l.code || '—', name: p?.name || baseName(l.name) })
  }

  return [...new Set([...out.keys(), ...back.keys()])]
    .map((key): ReconRow => {
      const o = out.get(key) ?? { nos: 0, kg: 0, colours: new Set<string>(), shared: false }
      const b = back.get(key) ?? { nos: 0, kg: 0, colours: new Set<string>(), shared: false }
      const n = names.get(key)!
      return {
        key, code: n.code, name: n.name,
        sentNos: o.nos, sentKg: o.kg,
        recvNos: b.nos, recvKg: b.kg,
        pendingNos: Math.max(0, o.nos - b.nos),
        pendingKg: o.nos > 0
          ? +((o.kg / o.nos) * Math.max(0, o.nos - b.nos)).toFixed(2)
          : 0,
        extraNos: Math.max(0, b.nos - o.nos),
        kgPct: o.kg > 0 ? +(((b.kg - o.kg) / o.kg) * 100).toFixed(1) : null,
        colours: [...b.colours].sort(),
        sharedWeighment: o.shared || b.shared,
      }
    })
    .sort((a, c) => c.pendingNos - a.pendingNos || c.sentNos - a.sentNos)
}

export interface ReconTotals {
  sentNos: number; sentKg: number
  recvNos: number; recvKg: number
  nosPct: number | null
  kgPct: number | null
  pendingNos: number
  pendingLines: number
  /** TBC is three sections clubbed, so its lines are worth three on the floor */
  tbcLines: number
}

export function reconTotals(rows: ReconRow[], receivedLines: CoatLine[] = RECEIVED): ReconTotals {
  const t = rows.reduce((a, r) => ({
    sentNos: a.sentNos + r.sentNos, sentKg: +(a.sentKg + r.sentKg).toFixed(2),
    recvNos: a.recvNos + r.recvNos, recvKg: +(a.recvKg + r.recvKg).toFixed(2),
    pendingNos: a.pendingNos + r.pendingNos,
  }), { sentNos: 0, sentKg: 0, recvNos: 0, recvKg: 0, pendingNos: 0 })

  return {
    ...t,
    nosPct: t.sentNos > 0 ? +(((t.recvNos - t.sentNos) / t.sentNos) * 100).toFixed(1) : null,
    kgPct: t.sentKg > 0 ? +(((t.recvKg - t.sentKg) / t.sentKg) * 100).toFixed(1) : null,
    pendingLines: rows.filter(r => r.pendingNos > 0).length,
    tbcLines: receivedLines.filter(isTbc).length,
  }
}
