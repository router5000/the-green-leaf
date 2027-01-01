# Medical-claim copy in Supabase (review before any DB edit)

Generated Jan 1 2027 for the round-two audit fixes. **Nothing here has been written to the database.**

The site already hides these sentences at render time (`src/lib/medicalClaims.ts`: profile copy, JSON-LD,
meta descriptions, compare pages, listings, terpene hubs, llms-full, API search). This file lists the stored rows so
the data itself can be cleaned up with review. Once a row is edited, the render-time filter becomes a no-op for it.

`medical-claims-2027-01.csv` columns:

- `table`, `strain_id`, `slug`, `field`: the row and column to edit.
- `sentences_to_remove`: each sentence that frames the strain as managing, treating or relieving a health condition
  (separated by ` | `). These sentences carry no citation.
- `proposed_text`: the full field with exactly those sentences removed. No text is added or reworded.
  For `strain_seo.meta_description` the proposal is empty: clear it, and the site builds a description from the
  strain's data (the code already ignores a stored meta description that contains a medical claim).

Counts: 85 rows across 77 published strains (62 `strains.description`, 4 `strains.short_description`,
19 `strain_seo.meta_description`), 90 sentences in total.

Not changed in data: 89 published strains have `effects` rows with `effect_type = 'medical'` (e.g. "depression").
The profile now labels that group "Wellness uses consumers report (not medical advice)" instead of
"Medical Benefits". Whether to keep, re-source or delete those rows is a separate data decision.
