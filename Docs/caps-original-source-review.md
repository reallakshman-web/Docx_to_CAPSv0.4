# Highlighting the original Word source

If the CAPS mapping used the original DOCX directly, use **Download Word transfer review**. If the mapping used a reconstructed Word file, open **Highlight an original Word document**, select the original DOCX and its reviewed source-link JSON, then use **Download highlighted original DOCX**. Files are processed locally and the original is not overwritten.

The optional source-link JSON format is `caps-original-link/v1`. It contains `workingWordSha`, `workingHtmlSha`, `originalWordSha`, `originalHtmlSha`, and `links`. Each link contains the CAPS `column`, the ordered `workingIds` from the field evidence, and the corresponding ordered `originalIds` from the original Word preservation audit. Use explicit physical occurrence IDs, not text search. The split-MESC case can join a different number of cells only when the complete original identifier matches the emitted identifier.

A link is not a mapping approval. The app checks the identity of both documents, the actual transferred value, and the original HTML preservation audit before highlighting green. Missing links remain yellow and are counted. A mismatched or conflicting link does not alter the current export. PDF-only inputs have no original DOCX to highlight.

Benchmark link files must remain in the private benchmark folders, not the repository or Pages artifact.
