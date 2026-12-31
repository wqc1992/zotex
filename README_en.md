# Zotex

Zotex inserts Zotero citations in VS Code documents in LaTeX language mode. Both commands append missing entries to the bibliography declared by `\bibliography` or `\addbibresource` in the current file, creating it if necessary. Existing entries are preserved. Zotex rejects incomplete exports, duplicate keys in an export and keys that conflict with existing entries. If a document edit fails after the bibliography was updated, the warning identifies the updated file. Save pending edits to the bibliography first. If export or writing fails, the citation is not inserted.

Based on [RayKr/zotex](https://github.com/RayKr/zotex).

## Usage

Start Zotero with Better BibTeX installed. Open a LaTeX document and search for Zotex in the Command Palette.

| Command | Shortcut | Action |
| --- | --- | --- |
| Zotex: Add Citation | `Ctrl+Z` | Choose items in the Zotero picker. |
| Zotex: Add Zotero Selected Citation | `Ctrl+S` | Cite the current Zotero selection directly. |

These shortcuts may override Undo and Save in LaTeX editors. Search for Zotex in Keyboard Shortcuts to change or remove them.

Selecting multiple items inserts `\cite{smith2024, lee2025}`. To append keys, place the cursor inside a recognized citation, immediately before or after it, or separated from it only by ordinary spaces. Adjacent citations with identical commands and optional arguments merge into one. Existing keys retain their first occurrence order, followed by new keys. If the commands or notes differ, Zotex appends to the nearer citation, with ties going to the left. Tabs, line breaks and punctuation prevent merging. Zotex preserves the command and optional arguments, removes duplicate keys within the target citation and fills missing Bib entries even for existing keys.

Cancelling the picker leaves both files unchanged. Only Bib export has a 30-second timeout.

Paths are relative to the current TeX file. For example, `\bibliography{ref}` in `main.tex` and `\bibliography{../ref}` in `supplementary/supp.tex` share one file. Zotex supports one bibliography per document. If it finds multiple distinct Bib files, it warns you and leaves the document and bibliographies unchanged. It ignores comments and common verbatim environments. It does not follow includes or expand TeX macros.

## Settings

- `zotex.latexCitationCommand` defaults to `cite`. Set a command name such as `textcite` or `citep*` without braces. A leading backslash is optional. You can configure each workspace folder separately.
- Zotex recognizes the configured command and `cite`, `citet`, `citep`, `citet*`, `citep*`, `citeauthor` and `citeyear` when appending keys.
- `zotex.defaultBibName` defaults to `ref.bib` and applies only when no bibliography is declared. Use an absolute path or a path relative to the current LaTeX file, such as `../ref.bib`. The parent directory must exist.
- `zotex.bibliographyPackage` defaults to `auto`. Zotex prioritizes BibTeX when it detects `\bibliography` or `natbib`. Otherwise, `\addbibresource` or the `biblatex` package selects BibLaTeX. Without a hint, Zotex uses BibTeX. Select `bibtex` or `biblatex` to override the format.
- `zotex.serverUrl` defaults to `http://localhost:23119`. Zotex appends `/better-bibtex`.
- `zotex.minimizeAfterPicking` defaults to `false`. Enable it to minimize Zotero after picking items.
