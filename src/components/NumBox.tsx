/* ── A box you can actually type a number into ─────────────────────────────
   Theirs, on 21-11 at 23:34: "unable to enter weight in ESTIMATE", and a
   minute later, "rate also unable to enter." And again on 18-12, of the
   coating book: "it's not working."

   The same fault, in a screen that never got the fix. A box that reads its
   value back out of the form on every keystroke and puts a number there
   cannot be typed into: type 3, then the decimal point, and Number("3.") is
   3, so the point is swallowed before it reaches the screen and 3.999
   cannot be written at all. Worse, Number("") of a cleared box is 0 but
   Number(".") is NaN — and NaN spreads. It went into the line, the line
   went into the column, and the foot of the coating book read NaN against
   every figure the shop had entered that day. A sheet that says NaN is a
   sheet nobody can use, which is exactly what they told us twice.

   So this keeps what was typed, character by character, while the field has
   the cursor, reads the number back only when it is left alone, and never
   hands out NaN.                                                          */

import { useEffect, useState, type InputHTMLAttributes } from 'react'

type Rest = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>

function useTyped(value: number | null) {
  const shown = (n: number | null) => (n === null || n === 0 || Number.isNaN(n) ? '' : String(n))
  const [text, setText] = useState(shown(value))
  const [typing, setTyping] = useState(false)
  useEffect(() => { if (!typing) setText(shown(value)) }, [value, typing])
  return { text, setText, typing, setTyping, shown }
}

/** Digits and one point. Anything else is simply not typed. */
const OK = /^\d*\.?\d*$/

export function NumBox({ value, onChange, ...rest }: {
  value: number
  onChange: (n: number) => void
} & Rest) {
  const t = useTyped(value)
  return (
    <input {...rest} inputMode="decimal" value={t.text}
      onFocus={e => { t.setTyping(true); e.currentTarget.select() }}
      onBlur={() => { t.setTyping(false); t.setText(t.shown(value)) }}
      onChange={e => {
        const raw = e.target.value
        if (!OK.test(raw)) return
        t.setText(raw)
        const n = Number(raw)
        onChange(raw === '' || !Number.isFinite(n) ? 0 : n)
      }} />
  )
}

/* ── The same box, where blank means something ─────────────────────────────
   On a coating sheet a weight left empty is not nought: it is the row that
   went on the scale with the one above it, and the book says so in that
   column — "weighed above". So blank gives back nothing at all, and a
   figure half typed never reaches the sheet as NaN.                       */
export function KgBox({ value, onChange, ...rest }: {
  value: number | null
  onChange: (n: number | null) => void
} & Rest) {
  const t = useTyped(value)
  return (
    <input {...rest} inputMode="decimal" value={t.text}
      onFocus={e => { t.setTyping(true); e.currentTarget.select() }}
      onBlur={() => { t.setTyping(false); t.setText(t.shown(value)) }}
      onChange={e => {
        const raw = e.target.value
        if (!OK.test(raw)) return
        t.setText(raw)
        if (raw === '') { onChange(null); return }
        const n = Number(raw)
        /* "." and "12." are somebody mid-figure: the box keeps them, the
           sheet keeps what it had until there is a number to put there. */
        if (Number.isFinite(n) && raw !== '.') onChange(n)
      }} />
  )
}
