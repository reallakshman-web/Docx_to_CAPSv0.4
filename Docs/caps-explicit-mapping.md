# Explicit CAPS DN/MESC matrix mapping

In **CAPS → Explicit CAPS mapping**, load the structured Word run or a matching HTML and audit pair. Select the physical matrix, one-based header and data rows, prefix and size columns, suffix width, and exact not-applicable marker. DN is read from the selected header. MESC is the literal prefix and suffix, without inference or padding.

The 30-column and 28-column choices describe observed workbook layouts, not verified importer contracts. The 28-column variant omits Ca (in) and Rating. The matrix maps only MESC and Size 1 (DN). Other fields remain unresolved until explicitly bound. Non-selected tables, invalid cells and declared exclusions stay in the audit. This is a preview, not an approved CAPS file.

## Database input

Import an authority-approved JSON snapshot with schema "caps-db/v1", nonempty "authority" and "version", and "rows". Each row has "mesc" (ten digits as a string), "dn" (positive integer), and "values" (object of named scalar fields). Bind each desired CAPS column separately. The join key is exactly (MESC, DN). Missing records, duplicated keys, missing fields, explicit nulls and numeric zero remain distinct. Field evidence records DB digest, version, authority and row position. No database is preloaded, and reference workbooks are not treated as the database.

The evidence download is JSON, not CAPS CSV/XLSX. Confirm required fields and types against the actual importer before calling any later export importer-ready.
