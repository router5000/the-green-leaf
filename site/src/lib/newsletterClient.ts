/**
 * Client-side submit for the newsletter forms (homepage CTA and the inline
 * signup on articles and strain profiles). Posts to /api/newsletter, which
 * silently accepts and drops requests whose honeypot field is filled.
 */
export type NewsletterResult = { ok: boolean; message: string }

export async function submitNewsletter(input: { email: string; source: string; website: string }): Promise<NewsletterResult> {
  try {
    const res = await fetch('/api/newsletter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; alreadySubscribed?: boolean }
    if (!res.ok || !data.ok) return { ok: false, message: data.error || 'Something went wrong. Please try again.' }
    return {
      ok: true,
      message: data.alreadySubscribed
        ? "You're already on the list — thanks for being here."
        : "You're on the list. We'll keep it useful and spam-free.",
    }
  } catch {
    return { ok: false, message: 'Network error. Check your connection and try again.' }
  }
}

/** Honeypot value from the submitted form ('' for humans). */
export function honeypotValue(form: HTMLFormElement): string {
  const v = new FormData(form).get('website')
  return typeof v === 'string' ? v : ''
}
