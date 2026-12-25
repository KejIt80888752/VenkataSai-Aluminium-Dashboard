import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search, Plus } from 'lucide-react'

/* ── Picking one of our sections by typing ─────────────────────────────────
   The shop asked for this: typing the name beats hunting a dropdown. With
   thirty-odd sections a list is already tiresome, and their real list will
   be longer than ours.

   It filters on every word rather than on the whole string, so "2 shutter"
   finds "2 Track Sliding Shutter" — nobody types a section's name in the
   order the master happens to hold it. The code is searched too, since the
   man entering a purchase sheet often has the code in front of him and not
   the name.                                                               */

export interface PickOption {
  /** what the picker hands back; the code where a row has no separate id */
  id?: string
  code: string
  name: string
  /** every other spelling this row is known by, searched but not shown */
  alt?: string
}

/** The value a row stands for. One code may carry two lengths, so a row that
    brings its own id is identified by that and not by the code it shares. */
export const optValue = (o: PickOption) => o.id ?? o.code

/* ── Matching the way the shop types ──────────────────────────────────────
   Asked for on 20-11-2026:

     "' symbol, space, should be ignored. For 2.5x1.5 16' SG I will type
      16SG or 2.5*1.5 — both should get recognised."

   So the foot mark, the spaces, the hyphens and whichever of x, X, * or the
   multiplication sign somebody reaches for are all flattened on both sides
   before anything is compared. Dots are left alone, because 2.5 and 25 are
   not the same section.

   Each word is still matched on its own, so "2 shutter" finds a two track
   sliding shutter and "16 sg" finds the sixteen foot single groove — and a
   word typed with no spaces at all, like 16SG, is simply one word.        */
/* The word for the foot and inch marks goes the same way the marks do, so a
   man who types "american handle 6 inch" finds AMERICAN HANDLE 6" — theirs,
   on 21-11: "typing part of a keyword doesn't find the item... 6, 8, 10
   don't show. Make the dropdown work with partial text." */
export const loose = (s: string) =>
  (s || '')
    .toLowerCase()
    .replace(/[×✕✖*]/g, 'x')
    .replace(/[''"″`]/g, '')
    .replace(/\b(inches|inch|feet|foot|ft)\b/g, '')
    .replace(/[\s\-_/]/g, '')

/* Everything a Tab would normally reach, in the order it would reach it. */
const FOCUSABLE = 'input, select, textarea, button, [tabindex]:not([tabindex="-1"])'

/** Moves the focus to whatever sits after this box, the way Tab would have. */
function focusAfter(box: HTMLElement | null) {
  if (!box) return
  const all = [...document.querySelectorAll<HTMLElement>(FOCUSABLE)]
    .filter(el => !el.hasAttribute('disabled') && el.offsetParent !== null)
  /* The box now holds the settled button in place of the text field. */
  const mine = box.querySelector<HTMLElement>(FOCUSABLE)
  const i = mine ? all.indexOf(mine) : -1
  if (i >= 0) all[i + 1]?.focus()
}

export function SectionPicker({ options, value, onChange, onCreate, createLabel = 'item', placeholder = 'Type a section name…', className }: {
  options: PickOption[]
  /** the chosen section's code, or '' for none */
  value: string
  onChange: (code: string) => void
  /** offered so a shop can sell what the master has never heard of, or bill
      a customer it has not dealt with, rather than wait on somebody to add
      it. It is offered whatever the list is showing — see below. */
  onCreate?: (typed: string) => void
  /** what the new one is: "item", "customer", "supplier". */
  createLabel?: string
  placeholder?: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const boxRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  /* ── Why the list is drawn outside the table ──────────────────────────
     The shop typed DV into a quotation and no list came up. It was coming
     up — and being cut off, because the row sits in a table that scrolls
     sideways, and anything a browser draws inside a scrolling box is
     clipped to it. On the last row of a short table there was nowhere left
     inside the box for the list to go.

     So it is drawn at the top of the page instead and placed over the
     input, which no box can clip. It follows the input while the page or
     the table scrolls, and flips above it when there is more room there. */
  const [at, setAt] = useState<
    { left: number; top: number; width: number; drop: 'down' | 'up'; room: number } | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const place = useCallback(() => {
    const el = boxRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const below = window.innerHeight - r.bottom - 8
    const above = r.top - 8
    /* Dropping upward only when there is genuinely more room there, and the
       list is given the smaller of what it wants and what is actually free —
       otherwise it ran off the top of the window and the rows at the far end
       could not be reached at all. */
    const drop: 'down' | 'up' = below < 160 && above > below ? 'up' : 'down'
    setAt({
      left: Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 230) - 8)),
      top: drop === 'down' ? r.bottom + 4 : r.top - 4,
      width: Math.max(r.width, 230),
      drop,
      room: Math.max(120, (drop === 'down' ? below : above) - 6),
    })
  }, [])

  useEffect(() => {
    if (!open) return
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, place])

  const chosen = options.find(o => optValue(o) === value)

  const hits = useMemo(() => {
    const words = query.trim().split(/\s+/).map(loose).filter(Boolean)
    if (!words.length) return options.slice(0, 50)
    return options
      .filter(o => {
        const hay = loose(`${o.name} ${o.code} ${o.alt ?? ''}`)
        return words.every(w => hay.includes(w))
      })
      .slice(0, 50)
  }, [options, query])

  /* Already on the list, spelled the same way: there is nothing to add. */
  const exactHit = useMemo(() => {
    const q = loose(query)
    return !!q && options.some(o => loose(o.name) === q || loose(o.code) === q)
  }, [options, query])

  /* A click anywhere else closes it, which is what a dropdown would do.
     The list itself is outside this element now, so it is marked and the
     mark is checked — otherwise choosing from it would close it first. */
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      if (boxRef.current?.contains(t)) return
      if (t.closest?.('[data-section-picker-list]')) return
      setOpen(false)
    }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])

  useEffect(() => { setActive(0) }, [query])

  /* ── Following the arrow keys ─────────────────────────────────────────
     "Unable to move arrow marks and select." The arrows were moving the
     highlight the whole time — down past the bottom of a box only sixty
     pixels tall, with nothing scrolling to follow it. Three presses and the
     chosen row was out of sight, so it read as a dead key.

     The list now scrolls to whatever is highlighted, which is what makes an
     arrow key feel like it is doing something. */
  /* The arrow keys were moving the highlight and nothing was moving with it,
     so on a list longer than the box the highlight walked off the bottom and
     looked like nothing was happening. It is kept in view now. */
  useEffect(() => {
    if (!open) return
    const el = listRef.current?.querySelector<HTMLElement>(`[data-row="${active}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [active, open, hits.length])

  const choose = (o: PickOption) => {
    onChange(optValue(o))
    setQuery('')
    setOpen(false)
  }

  /* ── Getting through the form on the keyboard ─────────────────────────
     Theirs, on 21-11: "make the Tab key move between fields properly, not
     only the mouse." Tab did move on — and left the typing behind, because
     the box only took a choice from Enter or a click, so the next field was
     reached with nothing picked. Tab now takes whatever is highlighted and
     then does what Tab does, which is how every accounting package behaves. */
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, hits.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (hits[active]) choose(hits[active]) }
    /* ── And Tab has to land somewhere ────────────────────────────────
       Theirs again, on 25-12: "after entering item, when pressed tab it
       should move to next tab." Taking the highlighted row was only half
       of it. The moment one is taken this box stops being a text field
       and becomes the settled button, so the element the browser was
       about to Tab away *from* no longer exists and the focus fell to
       the page. Three fields later nothing was typing. The next field is
       taken hold of here instead, once the row has settled. */
    else if (e.key === 'Tab' && !e.shiftKey) {
      if (open && query.trim() && hits[active]) {
        choose(hits[active])
        e.preventDefault()
        const from = boxRef.current
        setTimeout(() => focusAfter(from), 0)
      }
    }
    else if (e.key === 'Escape') { setOpen(false); setQuery('') }
  }

  return (
    <div ref={boxRef} className={`relative ${className ?? ''}`}>
      {chosen && !open ? (
        /* Settled: show what was picked, with a way to change or clear it. */
        /* ── Not a cross ──────────────────────────────────────────────
           Theirs, on 21-11: "the tick icon looks like a delete icon. Change
           it." A chosen line showed a tick and a cross side by side, and in
           a row that already has a red bin at the end of it the cross read
           as a second way to delete the line rather than as a way to clear
           the box. A tick and a chevron say what they do: it is settled,
           and it can be changed. */
        <button type="button" title="Change this item"
          onClick={() => { setOpen(true); setTimeout(() => inputRef.current?.focus(), 0) }}
          className="input !py-1 !text-xs w-full flex items-center justify-between gap-2 text-left">
          <span className="flex items-center gap-1.5 min-w-0">
            <Check size={12} className="shrink-0" style={{ color: 'var(--green)' }} />
            <span className="truncate" style={{ color: 'var(--text-1)' }}>{chosen.name}</span>
          </span>
          <ChevronDown size={13} className="shrink-0 opacity-50" />
        </button>
      ) : (
        <>
          <div className="relative">
            <Search size={12} className="absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-4)' }} />
            <input
              ref={inputRef}
              data-section-picker-input
              className="input !py-1 !text-xs w-full !pl-7"
              placeholder={placeholder}
              value={query}
              onChange={e => { setQuery(e.target.value); setOpen(true) }}
              onFocus={() => setOpen(true)}
              onKeyDown={onKey}
            />
          </div>
          {open && at && createPortal(
            <div data-section-picker-list ref={listRef}
              className="fixed z-[70] overflow-auto rounded-lg shadow-2xl"
              style={{
                left: at.left, width: at.width, maxHeight: Math.min(240, at.room),
                ...(at.drop === 'down'
                  ? { top: at.top }
                  : { bottom: window.innerHeight - at.top }),
                background: 'var(--bg-card)', border: '1px solid var(--border-2)',
              }}>
              {hits.length === 0 && (
                <p className="px-3 py-2.5 text-[11.5px]" style={{ color: 'var(--text-4)' }}>
                  Nothing in the list matches "{query}". Spaces, the foot mark and × or * are ignored,
                  so 16SG and 2.5*1.5 both work.
                </p>
              )}
              {hits.map((o, i) => (
                <button key={optValue(o)} type="button" data-row={i}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(o)}
                  className="w-full text-left px-3 py-1.5 flex items-center justify-between gap-2"
                  style={i === active
                    ? { background: 'var(--brand)', color: '#fff' }
                    : { background: 'transparent' }}>
                  <span className="text-xs truncate"
                    style={{ color: i === active ? '#fff' : 'var(--text-1)' }}>{o.name}</span>
                  <span className="text-[10px] font-mono shrink-0"
                    style={{ color: i === active ? 'rgba(255,255,255,.75)' : 'var(--text-4)' }}>{o.code}</span>
                  {optValue(o) === value && <Check size={12} style={{ color: 'var(--green)' }} />}
                </button>
              ))}
              {/* ── Adding one is always on offer ──────────────────────────
                  Theirs, on 27-11: the option to add a customer "was there
                  before, now it is not". It was there — only when nothing
                  in the list matched at all. Type a new customer whose name
                  begins like one they already have and the list showed the
                  old one and no way to add the new, which is the commonest
                  case there is. It sits under the matches now, and names
                  what is being added rather than calling everything an
                  item. */}
              {onCreate && query.trim() !== '' && !exactHit && (
                <button type="button"
                  onClick={() => { onCreate(query.trim()); setQuery(''); setOpen(false) }}
                  className="w-full text-left px-3 py-2 flex items-center gap-2"
                  style={{
                    background: 'var(--bg-card2)',
                    borderTop: hits.length ? '1px solid var(--border-2)' : undefined,
                  }}>
                  <Plus size={13} style={{ color: 'var(--green)' }} />
                  <span className="text-xs" style={{ color: 'var(--text-1)' }}>
                    Add <b>{query.trim()}</b> as a new {createLabel}
                  </span>
                </button>
              )}
            </div>,
            document.body,
          )}
        </>
      )}
    </div>
  )
}
