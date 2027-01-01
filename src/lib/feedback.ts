/** The kinds of note people can send us, worded the same in both apps and in the admin panel's filter. */
export type FeedbackKind = 'idea' | 'problem' | 'other'

export const FEEDBACK_KINDS: { value: FeedbackKind; label: string; hint: string }[] = [
  { value: 'idea', label: 'Suggestion', hint: 'What would you like to see in the app?' },
  { value: 'problem', label: 'Report a problem', hint: 'What went wrong, and on which page?' },
  { value: 'other', label: 'Feedback', hint: 'What would you like us to know?' },
]

export const FEEDBACK_ROW = 'Feedback or report a problem'
export const FEEDBACK_NOTE = 'We read every note, and may reply to your email.'
