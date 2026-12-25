/* ── Stock and its minimum, place by place ─────────────────────────────────
   Theirs, on 25-12-2026:

     "Below minimum stock should be available for all Shop, Shop 2, Godown,
      4F — place wise and total also. To ensure shifting between godown and
      shop."

   The second sentence is the whole point and it is what the old alert could
   not do. One minimum against one total answers "do we buy more". It cannot
   answer "the counter is empty and there are two hundred of them upstairs",
   which is the question actually asked across the shop every morning — and
   the answer to it is a trolley, not a purchase order.

   So the minimum is held per place. Each row is one product at one of their
   four locations, with what is lying there and what ought to be. A product
   below its minimum at the shop while another location holds a surplus is
   not a shortage at all: it is a shift, and the alert says which place to
   bring it from.

   Nothing is seeded. The places are their own four codes and the quantities
   are theirs to enter — guessing where their stock is lying would be worse
   than an empty table.                                                    */

import { useMemo } from 'react'
import { useCrud } from '@/lib/store'
import { LOCATION_CODES } from './partycodes'

export const PLACES = LOCATION_CODES.map(l => l.code)

export interface PlaceStock {
  /** `${code}@${place}` — one product at one place */
  id: string
  code: string
  name: string
  /** one of PLACES */
  place: string
  onHand: number
  /** what ought to be lying here, not across the business */
  minStock: number
}

export const placeStockId = (code: string, place: string) => `${code}@${place}`

export function newPlaceStock(code: string, name: string, place: string): PlaceStock {
  return { id: placeStockId(code, place), code, name, place, onHand: 0, minStock: 0 }
}

const idOf = (r: PlaceStock) => r.id

export function usePlaceStock() {
  const crud = useCrud<PlaceStock>('placestock', [], idOf)
  return { ...crud, rows: crud.rows }
}

/* ── What is short, and where it can come from ─────────────────────────── */

export interface PlaceShort {
  code: string
  name: string
  place: string
  onHand: number
  minStock: number
  /** how many pieces short of the minimum at this place */
  shortBy: number
  /** places holding more than their own minimum, and by how much */
  spareAt: { place: string; spare: number }[]
  /** every piece of this product across all four places */
  totalOnHand: number
  /** the four minimums added up */
  totalMin: number
}

/**
 * Every product below its minimum at a place, with where to shift it from.
 *
 * A place holding more than its own minimum has spare; that spare is what
 * can be moved without opening a hole somewhere else, which is why it is
 * measured against that place's minimum and not against nought.
 */
export function shortByPlace(rows: PlaceStock[]): PlaceShort[] {
  const byCode = new Map<string, PlaceStock[]>()
  for (const r of rows) {
    const list = byCode.get(r.code) ?? []
    list.push(r)
    byCode.set(r.code, list)
  }

  const out: PlaceShort[] = []
  for (const [code, list] of byCode) {
    const totalOnHand = list.reduce((s, r) => s + r.onHand, 0)
    const totalMin = list.reduce((s, r) => s + r.minStock, 0)
    for (const r of list) {
      if (r.minStock <= 0 || r.onHand > r.minStock) continue
      out.push({
        code, name: r.name, place: r.place,
        onHand: r.onHand, minStock: r.minStock,
        shortBy: Math.max(0, r.minStock - r.onHand),
        spareAt: list
          .filter(o => o.place !== r.place && o.onHand - o.minStock > 0)
          .map(o => ({ place: o.place, spare: o.onHand - o.minStock }))
          .sort((a, b) => b.spare - a.spare),
        totalOnHand, totalMin,
      })
    }
  }
  return out.sort((a, b) => b.shortBy - a.shortBy || a.name.localeCompare(b.name))
}

/** The same question asked of the business as a whole, not of one place. */
export interface TotalShort {
  code: string
  name: string
  totalOnHand: number
  totalMin: number
  shortBy: number
  at: { place: string; onHand: number; minStock: number }[]
}

export function shortInTotal(rows: PlaceStock[]): TotalShort[] {
  const byCode = new Map<string, PlaceStock[]>()
  for (const r of rows) {
    const list = byCode.get(r.code) ?? []
    list.push(r)
    byCode.set(r.code, list)
  }

  return [...byCode.entries()]
    .map(([code, list]) => {
      const totalOnHand = list.reduce((s, r) => s + r.onHand, 0)
      const totalMin = list.reduce((s, r) => s + r.minStock, 0)
      return {
        code, name: list[0].name, totalOnHand, totalMin,
        shortBy: Math.max(0, totalMin - totalOnHand),
        at: list.map(r => ({ place: r.place, onHand: r.onHand, minStock: r.minStock })),
      }
    })
    .filter(t => t.totalMin > 0 && t.totalOnHand <= t.totalMin)
    .sort((a, b) => b.shortBy - a.shortBy || a.name.localeCompare(b.name))
}

/** A place with the totals standing against it, for the strip of cards. */
export interface PlaceSummary {
  place: string
  lines: number
  onHand: number
  minStock: number
  short: number
}

export function placeSummaries(rows: PlaceStock[]): PlaceSummary[] {
  const places = [...new Set([...PLACES, ...rows.map(r => r.place)])]
  return places.map(place => {
    const mine = rows.filter(r => r.place === place)
    return {
      place,
      lines: mine.length,
      onHand: mine.reduce((s, r) => s + r.onHand, 0),
      minStock: mine.reduce((s, r) => s + r.minStock, 0),
      short: mine.filter(r => r.minStock > 0 && r.onHand <= r.minStock).length,
    }
  })
}

/** A hook so a page does not have to recompute all three every render. */
export function usePlaceAlerts() {
  const store = usePlaceStock()
  const rows = store.rows
  return {
    store,
    rows,
    byPlace: useMemo(() => shortByPlace(rows), [rows]),
    inTotal: useMemo(() => shortInTotal(rows), [rows]),
    summaries: useMemo(() => placeSummaries(rows), [rows]),
  }
}
