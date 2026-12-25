/* ── Which tax a GSTIN decides ─────────────────────────────────────────────
   Theirs, on 25-12-2026: "Tax Invoice — based on GSTIN it should select IGST
   or CGST+SGST."

   They are right that it should not be a question. The first two digits of
   a GSTIN are the state the registration sits in, and the rule follows from
   that with nothing left to judge: the same state as ours is an intra-state
   supply and the tax splits into CGST and SGST; any other state is
   inter-state and the whole of it is IGST.

   Ours is 29AEVPN0549N1ZK — Karnataka, 29 — so a customer whose GSTIN starts
   29 is CGST + SGST and everybody else is IGST. That is read off the company
   record rather than written here, so moving the firm would not leave a 29
   buried in a helper.

   An unregistered customer has no GSTIN at all. That is not inter-state: an
   unregistered buyer standing at the counter in Bengaluru is as intra-state
   as a registered one, so a missing GSTIN leaves the place of supply where
   it was and the form says why rather than guessing.                      */

import { COMPANY } from '@/data/company'

/** The two digits a GSTIN opens with, or '' where there is no usable one. */
export function stateCodeOf(gstin: string | null | undefined): string {
  const g = (gstin ?? '').replace(/\s/g, '').toUpperCase()
  return /^\d{2}[A-Z0-9]{13}$/.test(g) ? g.slice(0, 2) : ''
}

/** Ours. Read off the company record, not written in. */
export const HOME_STATE_CODE = stateCodeOf(COMPANY.gstin) || COMPANY.stateCode

/** The state names against the codes we are likely to meet, for the note
    beside the place of supply. Anything not here is named by its code. */
const STATE_BY_CODE: Record<string, string> = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan',
  '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh',
  '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura',
  '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand',
  '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra',
  '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala',
  '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman & Nicobar',
  '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
  '97': 'Other Territory', '99': 'Centre',
}

export const stateOfGstin = (gstin: string | null | undefined): string => {
  const c = stateCodeOf(gstin)
  return c ? (STATE_BY_CODE[c] ?? `State code ${c}`) : ''
}

export interface PlaceOfSupply {
  /** true where the whole tax is IGST */
  interState: boolean
  /** false where there was no GSTIN to read, so nothing was decided */
  decided: boolean
  /** the state the GSTIN sits in, where there was one */
  state: string
  /** what to put under the field, in plain words */
  why: string
}

/**
 * What a customer's GSTIN says the place of supply is.
 *
 * Nothing is decided where there is no GSTIN — an unregistered buyer is
 * not an out-of-state one — so `decided` is false and whatever is already
 * set stays set.
 */
export function placeOfSupply(gstin: string | null | undefined): PlaceOfSupply {
  const code = stateCodeOf(gstin)
  if (!code) {
    return {
      interState: false, decided: false, state: '',
      why: 'No GSTIN on this customer, so the place of supply is left as it is. Set it yourself if the sale crosses the state line.',
    }
  }
  const inter = code !== HOME_STATE_CODE
  const state = STATE_BY_CODE[code] ?? `state code ${code}`
  return {
    interState: inter, decided: true, state,
    why: inter
      ? `GSTIN begins ${code} — ${state}, outside ${STATE_BY_CODE[HOME_STATE_CODE] ?? HOME_STATE_CODE}. The whole tax is IGST.`
      : `GSTIN begins ${code} — ${state}, the same state as ours. The tax splits into CGST and SGST.`,
  }
}
