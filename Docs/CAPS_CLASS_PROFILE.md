# Explicit CAPS class profiles

In Word-to-Table, create **Structured Word HTML** under **Word/HTML diff**.
Under **CAPS → Explicit CAPS mapping**, load that run, pick the physical table,
select the layout, and enter the physical mapping. The app does not infer
engineering values from neighbouring rows or workbook examples.

## Class controls

- **Apply explicit class values**: enter the class identifier, revision, authority,
  and profile version. Download this profile or reopen it for another run.
  A downloaded profile declares the user's input; it is not a certification.
- **Corrosion allowance (mm)** and **Rating** take one user-entered value
  each for the entire piping class. Empty means unresolved; allowance zero is
  a real value. Exact inch conversion needs no format setting. If rounding is
  needed for CAPS-30, explicitly choose the decimal places in the separate
  inch output formatting settings (decimal half-up). CAPS-28 omits Ca (in).
- Rating is never inferred from design pressure, pipe schedule or the catalog
  when a class profile is active. A plain positive whole number is stored as
  a number; other nonempty labels are kept literally. CAPS-28 omits Rating.

## Physical layouts

Confirm a single-DN suffix matrix, a full-MESC run/branch table, an inclusive
run-range table, or a bolt set. For range tables enter the permitted run DN
series. The converter does not manufacture a series from endpoints. For bolt
sets bind the variant and pipe DN separately, plus count, metric length and
inch diameter token where present. An optional physical component identifier
provides another exact discriminator, without altering Short name. Raw source
cells and profile inputs are preserved in downloaded evidence. Alphanumeric
MESC remains unresolved until a qualified source rule is supplied.

### Thermowell lengths and assembly uses

For **Thermowell lengths**, select the preserved title cell, the physical
Length (mm) / MESC header row, then the data table and its two columns. These
can be in the same table or in separate tables in the same Word story, in
source order. A single explicit DN comes from the title; ranges, mixed DNs,
missing titles, and invalid or fractional stem lengths stay unresolved.
Stem length is retained in the evidence, never written to Bolt length. A
catalog key may use the exact heading as its component token, or use the
explicit component identifier column when a distinct token is present.
The legacy provisional view no longer substitutes DN 50 or guesses a
thermowell code, application or material.

For **Assembly uses**, select the assembly title, data rows and exact
component description, quantity and full MESC columns. All valid uses remain
in evidence, including repeated references to the same MESC. The assembly
title DN and use quantity do not supply component DN or bolt count. A matching
class/revision v2 catalog may contribute a canonical single-size record only
from a unique exact MESC and component token, constrained by the selected
family if supplied. A mixed table can leave family unset; multiple matching
families remain ambiguous. Repeated uses of the same catalog identity retain
separate provenance but produce one canonical candidate. Bolt-set selection
is not inferred from a generic assembly description; use an explicit bolt
table and variant for those fields.

## Contextual catalog

Import a local JSON snapshot with schema caps-db/v2. It declares version,
authority, classId, revision, and rows. Rows contain mesc, kind, family and
contextual fields: single needs dn; pair needs dn and branchDn; bolt needs
pipeDn and variant. Add component if the source mapping includes a component
identifier. Optional dimensions not used by the kind must be absent or null.
Use values for named properties and units for explicit metadata. Choose
which catalog field supplies each CAPS output. An approved alternate name
must be represented by its exact source token in the versioned catalog.
Multiple records matching the same complete key stay ambiguous. Catalog and
class revision mismatch leaves catalog-backed fields unresolved, but does
not hide mapped source fields. The previous caps-db/v1 format remains
available for earlier single-DN mappings without contextual profile inputs.

The typed export policy is still separate. For example, if bolt rows use an
explicitly inapplicable Size 1 DN, the export policy must permit its null.
Record-level problems remain in the audit. No reference workbook is shipped
as a production catalog, and no example class values are preloaded.
