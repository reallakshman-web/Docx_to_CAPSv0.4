# Word preservation and review

Use **Open .docx file → Word/HTML diff → Preserve Word structure and review conversion**. This option starts from original Word package bytes, not the refined grid. It does not apply header guesses, invent numeric values, recompute Word fields, or perform CAPS mapping.

- **Structured HTML** keeps physical table, row, cell, nested ownership, horizontal cell spans, paragraphs, and exact supported stored text and separators. It identifies each item by source hash, archive part, and stable traversal occurrence, with the exact Word XML path in the ledger.
- **Full audit JSON** binds the input and issued HTML by SHA-256. It lists all occurrences, statuses, raw and HTML text, and unsupported XML and parts. Successful comparisons mean structural and text preservation, not engineering interpretation. Blank structures have a disposition too.
- **Highlighted Word copy** retains all archive files and adds yellow (changed) or pink (not converted) markers to a copy. Invisible field instructions are marked at the nearest paragraph instead of on an invisible control run. The original is not modified. Physical Word layout and visual styling are not replicated in HTML.

Conventional Word headers, footers, notes and comments are inventoried separately. Cached field text may be preserved, but field execution and cross-story link resolution are outside this format. Legacy/vertical merges and grid offsets that cannot be rendered without guesswork are retained as metadata and reported. Images, binary objects, equations, tracked-change interpretation, and unknown content are not projected as verified data.

The legacy table/refinement and CAPS tabs remain available without changes. The structured source HTML is the provenance input for explicit mappings; it is not automatically handed to the legacy CAPS heuristics.

Run the deterministic browser witnesses on the staged Pages build:
python -B scripts/build_pages.py --output .pages-site
npx playwright install chrome
node tests/word_preservation_browser.cjs

To run against a private real fixture locally, set WORD_PRESERVATION_NATIVE and WORD_PRESERVATION_OUTPUT before the browser command. Create the output directory first and keep artifacts outside the repository. To verify those artifacts with an independent XML/HTML reader, pass four filenames in order to scripts/check_word_preservation_native.py: original DOCX, structured HTML, audit JSON, review DOCX.
