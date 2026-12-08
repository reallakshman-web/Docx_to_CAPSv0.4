# Typed CAPS exports

1. Run the explicit mapping preview. To export multiple matrix families together, save each reviewed matrix and choose **Preview combined matrices**. All saved matrices must share the same source, layout and DB snapshot. Cross-matrix duplicate keys remain unresolved.
2. Open **Export typed CAPS CSV / XLSX** and load an approved field profile.
3. Select **Check exportable rows**. Read the exception counts and download the audit before using any partial file.
4. Download CSV or XLSX. Both are built from the same typed records. The XLSX is preferred for opening identifiers with leading zeros in Excel. The CSV carries exact identifier text but the receiving software must import that column as text.

The JSON profile declares "schema": "caps-export/v1", an observed layout ("profile": "caps-30" or "caps-28"), a human name, authority, version, and "fields" in exactly the layout order. Each field has its column name, a type (text, identifier, integer, or decimal), explicit allowBlank, and its unit if applicable. Size 1 (DN) requires integer and unit DN. MESC number requires identifier. For DB-bound units, each input DB row can declare a "units" object keyed by its field names. Units must match the typed field policy exactly; no implicit conversion is performed. An explicit catalog null may export as blank only if the policy allows it. An unresolved lookup cannot export as a blank.

Rows outside the policy stay in evidence. Downloads are labeled CAPS_PARTIAL if data or tables are unresolved. No successful file is created when all rows are unresolved. Formula-like text is refused in CSV without changing the text value; XLSX serializes the same value literally as a string. Download the audit after exporting to capture the file hashes. Importer compatibility and engineering authority are not inferred from a matching workbook.
