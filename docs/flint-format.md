# Flintstroke exercise format v1

A `.flint` file describes one exercise in UTF-8 JSON. [Try the prefix sum loop](examples/prefix-step.flint) by dropping the file on the Library. The preview is read-only. **Practice now** uses the file’s training conditions for a scratch run. **Add to library** saves the excerpt as a new template. Later sessions use the settings selected in the Library.

## Required fields

| Field | Contract |
| --- | --- |
| `format` and `version` | String `"flintstroke"` and integer `1` |
| `language` | One of the IDs in [code-languages.json](../electron/code-languages.json). Use `plaintext` for unregistered source languages. |
| `from` and `to` | Positive, inclusive, one-based original line numbers. The difference plus one must equal the number of source lines. |
| `source` | Only the chosen lines, with LF separators on export. Preserve indentation. The source must contain a nonblank character and no NUL. |
| `options.mode` | `copy` or `recall` |
| `options.layout` | `ghost`, `rows` or `columns` |
| `options.feedback` | `block`, `live`, `line` or `end` |
| `options.loose` | Boolean, true only for `cpp` |
| `options.follow`, `options.highlight` and `options.dim` | Booleans for scroll following, active line highlighting and dimming |

The size limit is 2 MiB for the entire document. In the preview, the original numbers identify where the excerpt came from. In the new exercise the first line becomes line 1. Recall hides the target and waits for submission. A receiver can use their own font, indentation preferences and keyboard.

## Exporting without comments

When **Type comments** is off in a C or C++ template and the selected range contains comments, the exporter writes the practice text, with `from` equal to 1 and `to` equal to the resulting line count. Standalone comment rows and reference notes are omitted. A range containing only comments cannot be exported. The format stays at v1 and the recipient needs no special setting. A full local backup still contains the original template.

## Sharing and compatibility

**The source is readable by anyone who gets this file.** Check the preview, including comments, literals and identifiers, before sending it. Export omits template metadata, local paths, account details, scores and replay logs. The receiver’s file name supplies the local title.

[The reader](../src/flint.ts) accepts a UTF-8 BOM, validates the required fields and reconstructs the supported options. Unsupported versions and unknown language IDs are rejected. The file cannot supply editor settings, run code or load external resources. Keep the format version independent of the desktop app version.

See [format tests](../tests/studio.test.ts) and [desktop round trips](../e2e/studio.spec.ts).
