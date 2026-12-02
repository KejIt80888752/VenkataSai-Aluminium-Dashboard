/* ── The terms they have used before, to tick rather than type ─────────────
   Theirs, on 02-12: "in quotation and proforma, tick option for additional
   terms, rather than typing each time. Default points should be selected,
   already."

   So every line that has gone out at the foot of a document is kept, and
   the next document offers the lot as tick boxes with its own standard set
   already ticked. Nothing has to be typed twice, and a line typed once —
   "transport extra", "delivery in seven days" — is there to tick on every
   document after it, in the words they used.

   It is their vocabulary, not ours: nothing is in this list that the shop
   has not either been shipped with or written itself.                     */

import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_TERMS, type TermsKind } from '@/data/terms'

const KEY = 'vsa-terms-library'

const shipped = (): string[] => {
  const out: string[] = []
  for (const set of Object.values(DEFAULT_TERMS)) for (const t of set) if (!out.includes(t)) out.push(t)
  return out
}

const read = (): string[] => {
  try {
    const raw = localStorage.getItem(KEY)
    const p = raw ? JSON.parse(raw) : []
    return Array.isArray(p) ? p.filter(t => typeof t === 'string') : []
  } catch { return [] }
}

let typed = read()
const listeners = new Set<() => void>()

/** Everything on offer: what the shop was shipped with, then what it wrote. */
export const allTerms = (kind: TermsKind): string[] => {
  const own = DEFAULT_TERMS[kind] ?? []
  const out = [...own]
  for (const t of [...shipped(), ...typed]) if (!out.includes(t)) out.push(t)
  return out
}

/** A line that has gone out once is offered on every document after it. */
export function rememberTerms(lines: string[]) {
  const known = new Set([...shipped(), ...typed])
  const fresh = lines.map(t => t.trim()).filter(t => t && !known.has(t))
  if (!fresh.length) return
  typed = [...typed, ...fresh].slice(-40)
  try { localStorage.setItem(KEY, JSON.stringify(typed)) } catch { /* full or blocked */ }
  listeners.forEach(f => f())
}

export function useTermsLibrary(kind: TermsKind) {
  const [, bump] = useState(0)
  useEffect(() => {
    const f = () => bump(n => n + 1)
    listeners.add(f)
    return () => { listeners.delete(f) }
  }, [])
  return useCallback(() => allTerms(kind), [kind])()
}
