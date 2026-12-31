/**
 * The site's medical disclaimer (same wording as the footer), shown in-content
 * on every article and strain profile so it sits next to health-related claims.
 */
export const MEDICAL_DISCLAIMER_TEXT =
  'Content on The Strain Report is for educational and informational purposes only and is not medical advice. It does not diagnose, treat, cure, or prevent any disease. Always consult a qualified healthcare professional before using cannabis for any health-related purpose.'

export default function MedicalDisclaimer({ className = '' }: { className?: string }) {
  return (
    <aside
      aria-label="Medical disclaimer"
      className={`rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm leading-relaxed text-amber-900 ${className}`}
    >
      <p className="m-0">
        <strong>Medical disclaimer:</strong> {MEDICAL_DISCLAIMER_TEXT}
      </p>
    </aside>
  )
}
