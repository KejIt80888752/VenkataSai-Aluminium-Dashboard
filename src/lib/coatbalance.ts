/* ── The balance list ──────────────────────────────────────────────────────
   Theirs, on 23-12-2026: "Loaded DC, Received DC and Balance list."

   The balance is read two ways, because the shop asks it two ways.

   By coater, which is the one that matters for money: everything ever loaded
   to PC1 against everything ever received back from PC1, matched on the
   product rather than the printed name — a section leaves W/O and comes back
   Ivory, so the names never agree. What is left is standing in his yard.

   And by challan, which is the one that matters for an argument: this load
   went out on this number, this much came back against it, this much did not.
   A return that names no load counts for the coater but not against any one
   challan, and is said so rather than quietly spread across them.          */

import { reconcile, reconTotals, type ReconRow } from '@/data/coatrecon'
import type { BookLine } from './coatbook-store'
import type { CoatDc } from './coatdc'

export interface Balance {
  sentNos: number; sentKg: number
  backNos: number; backKg: number
  pendingNos: number
  /** what those pieces weighed going out, uncoated — their "weight also
      required for balance material", on 25-12 */
  pendingKg: number
  extraNos: number
  kgPct: number | null
  rows: ReconRow[]
  /** the products with something still out, worst first */
  pending: ReconRow[]
}

function weigh(sent: BookLine[], back: BookLine[]): Balance {
  const rows = reconcile(sent, back)
  const t = reconTotals(rows, back)
  return {
    sentNos: t.sentNos, sentKg: t.sentKg,
    backNos: t.recvNos, backKg: t.recvKg,
    pendingNos: t.pendingNos,
    pendingKg: +rows.reduce((s, r) => s + r.pendingKg, 0).toFixed(2),
    extraNos: rows.reduce((s, r) => s + r.extraNos, 0),
    kgPct: t.kgPct,
    rows,
    pending: rows.filter(r => r.pendingNos > 0),
  }
}

export interface DcBalance extends Balance {
  dc: CoatDc
  /** the received challans written against this load */
  returns: CoatDc[]
  closed: boolean
}

/** Every loaded challan, with what has come back against it. */
export function balanceByDc(dcs: CoatDc[], lines: BookLine[]): DcBalance[] {
  const loaded = dcs.filter(d => d.kind === 'loaded')
  const received = dcs.filter(d => d.kind === 'received')

  return loaded
    .map((dc): DcBalance => {
      const returns = received.filter(r => r.against === dc.id)
      const sent = lines.filter(l => l.dc === dc.id)
      const back = lines.filter(l => returns.some(r => r.id === l.dc))
      const b = weigh(sent, back)
      return { ...b, dc, returns, closed: sent.length > 0 && b.pendingNos === 0 }
    })
    .sort((a, b) => b.pendingNos - a.pendingNos || b.dc.date.localeCompare(a.dc.date))
}

export interface PartyBalance extends Balance {
  party: string
  loadedDcs: number
  receivedDcs: number
  /** returns from this coater that name no load */
  looseReturns: number
}

/** Every coater, with everything of ours still in his yard. */
export function balanceByParty(dcs: CoatDc[], lines: BookLine[]): PartyBalance[] {
  const parties = [...new Set(dcs.map(d => d.party).filter(Boolean))]

  return parties
    .map((party): PartyBalance => {
      const out = dcs.filter(d => d.kind === 'loaded' && d.party === party)
      const inn = dcs.filter(d => d.kind === 'received' && d.party === party)
      const sent = lines.filter(l => out.some(d => d.id === l.dc))
      const back = lines.filter(l => inn.some(d => d.id === l.dc))
      return {
        ...weigh(sent, back),
        party,
        loadedDcs: out.length,
        receivedDcs: inn.length,
        looseReturns: inn.filter(d => !d.against).length,
      }
    })
    .sort((a, b) => b.pendingNos - a.pendingNos || b.sentNos - a.sentNos)
}
