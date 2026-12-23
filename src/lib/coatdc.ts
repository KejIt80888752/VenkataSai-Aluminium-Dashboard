/* ── The coating book as DCs, not as dates ─────────────────────────────────
   Theirs, on 23-12-2026: "Is the book working sir — Loaded DC, Received DC
   and Balance list."

   The book they sent us was one sheet a date: what was lying on 01-09, what
   went out on 16/17-09, what came back on 21-09. That is a photograph of one
   week. The shop does not work a week at a time — a lorry goes to the coater
   on a challan, another comes back on a challan, and what has not come back
   is money standing in somebody else's yard.

   So the sheet is now a DC. Every load out is a loaded DC with its own
   number, date and coater; every return is a received DC against it; and the
   balance is one against the other, by coater and by challan.

   Their opening sheet stays as it is. It is not a DC and never was — it is
   what was lying before any of this started.                               */

import { useMemo } from 'react'
import { useCrud } from './store'

export type DcKind = 'loaded' | 'received'

export interface CoatDc {
  id: string
  /** their own challan number, written the way they write it */
  no: string
  kind: DcKind
  /** yyyy-mm-dd */
  date: string
  /** the coater: PC1, or whoever else takes the job work */
  party: string
  /** our side of it — where it went out from, or where it came back to */
  place: string
  /** a received DC may name the loaded DC it answers; '' where it does not */
  against: string
  note: string
}

/* ── Their own two challans, as the book arrived ───────────────────────── */

export const PAPER_LOADED = 'dc-paper-loaded'
export const PAPER_RECEIVED = 'dc-paper-received'

const SEED: CoatDc[] = [
  {
    id: PAPER_LOADED, no: '16/17-09', kind: 'loaded', date: '2026-09-17',
    party: 'PC1', place: 'M1 · S2 · V1', against: '',
    note: 'Your loading sheet of 16 and 17-09, as it arrived — three routes on one load.',
  },
  {
    id: PAPER_RECEIVED, no: '21-09', kind: 'received', date: '2026-09-21',
    party: 'PC1', place: 'Godown', against: PAPER_LOADED,
    note: 'What came back coated on 21-09, against the load of 16/17-09.',
  },
]

const idOf = (d: CoatDc) => d.id

export function newDc(kind: DcKind, no: string, party: string, place: string): CoatDc {
  return {
    id: `dc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    no, kind, party, place, against: '', note: '',
    date: new Date().toISOString().slice(0, 10),
  }
}

/**
 * The next challan number, following whatever they last wrote.
 *
 * Their numbers are typed, not generated — a challan book is a printed book
 * and its numbers are on the paper. This only offers the one after the last,
 * where the last is a plain number, and leaves the box empty otherwise rather
 * than inventing a format of our own.
 */
export function nextDcNo(dcs: CoatDc[], kind: DcKind): string {
  const nums = dcs
    .filter(d => d.kind === kind && /^\d+$/.test(String(d.no).trim()))
    .map(d => Number(String(d.no).trim()))
  /* Their first sheets are dated, not numbered — 16/17-09 is a date and the
     one after it is not 161710. Where the last challan is a plain number the
     next one is offered; otherwise the box is left empty for them to write
     what is printed on the paper. */
  return nums.length ? String(Math.max(...nums) + 1) : ''
}

export function useCoatDcs() {
  const crud = useCrud<CoatDc>('coatdc', SEED, idOf)

  /* Newest challan first — the one being written is the one wanted. */
  const all = useMemo(
    () => [...crud.rows].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
    [crud.rows],
  )

  return {
    ...crud,
    all,
    loaded: useMemo(() => all.filter(d => d.kind === 'loaded'), [all]),
    received: useMemo(() => all.filter(d => d.kind === 'received'), [all]),
    byId: useMemo(() => new Map(all.map(d => [d.id, d])), [all]),
  }
}

/** The coaters a challan has ever been written to, their own codes first. */
export function coatersOn(dcs: CoatDc[], known: string[]): string[] {
  const out = [...known]
  for (const d of dcs) if (d.party && !out.includes(d.party)) out.push(d.party)
  return out
}

export const dcLabel = (d: CoatDc) => `${d.kind === 'loaded' ? 'DC' : 'RC'} ${d.no}`
