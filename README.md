# Flintstroke

English · [简体中文](README.zh-CN.md) · [Русский](README.ru.md)　|　[Quick start](#quick-start) · [What’s new](CHANGELOG.md) · [Contribute](CONTRIBUTING.md)

**Practice typing the code you actually write.** Bring a function, a contest template or just the lines that slow you down. Flintstroke is an offline code typing trainer for Windows x64.

**[Download for Windows x64](https://github.com/vividStareium/flintstroke/releases/download/v0.2.1/Flintstroke-0.2.1-win-x64.zip)** · Portable ZIP, 145 MiB · [Release notes and SHA-256](https://github.com/vividStareium/flintstroke/releases/tag/v0.2.1)

![A prefix sum practice run, from choosing the example to exporting a score card](docs/showcase/flintstroke.gif)

*26 seconds in the desktop app, with scripted input on a built-in example.*

- **Edit freely.** Type the braces first, jump back into a loop, move a line or undo. Practice in a Monaco editor with a ghost reference, split the view or hide the answer.
- **Find where the time goes.** Compare correct completion times. Inspect slow keys, chords, sequences, editing actions and snippets. Auto Practice picks from your saved code.
- **Choose what to share.** Save a score as a PNG, or send a practice file with the exact lines you selected.

## Who uses it?

| If you want to… | Try this |
| --- | --- |
| Prepare for a programming contest | Type the Fenwick tree from memory and compare correct times. |
| Get faster at everyday edits | Import one function and repeat just the loop or expression that catches you out. |
| Learn a language | Follow the Python dictionary example in Ghost, then switch to Recall. |
| Understand a typing habit | Open Stats, inspect a recurring slow key or chord, and practice it in your own code. |

## Quick start

Extract the entire [Flintstroke-0.2.1-win-x64.zip](https://github.com/vividStareium/flintstroke/releases/download/v0.2.1/Flintstroke-0.2.1-win-x64.zip), or [build from source](#building-from-source).

<!-- guide:start -->

Open `Flintstroke.exe` at the top level of the Windows portable folder. Choose a language from the globe menu in the top right. Keep the whole folder together when moving it.

The app works offline without VS Code, Node.js or a remote service. This local build is unsigned.

Open **Examples → Prefix sums → Practice now** for a short C++ exercise. You can try all 20 examples without adding them to your library or history. Choose **Add to library** to use one for regular practice.

## Languages and editor

C++ includes strict matching and an optional token-aware loose mode. C, Python, Java, JavaScript, TypeScript, Go, Rust and C# support basic highlighting and strict practice. Other UTF-8 source files open as plain text with strict matching. There are 12 C++ examples and one for each of the other eight programming languages.

Open **Editor settings** beside the code language. Set the font, size, line height, tab width, indentation, cursor and automatic pairs. Choose **Import VS Code settings** to preview supported values from your local settings.json. Save to apply them inside Flintstroke. Your VS Code files stay untouched. Extensions, themes and custom keybindings are outside this version.

By default, the editor detects the template’s indentation. To change the exercise itself, choose **Create reindented copy** when available and review the new draft before saving.

## Interface language

Open the globe menu in the upper right of the workspace or tutorial. Select **简体中文**, **English** or **Русский**. A check mark identifies the current language. You can also tab to the button, press Space or Enter, use the arrow keys and confirm with Enter. Esc cancels. During a timed run, return to the workspace first. Your draft, undo history and current tutorial step stay in place. Some built-in Monaco commands pick up the new language on the next launch. Windows supplies the system file picker.

A new profile follows the first supported language in your Windows preferences. All Chinese variants currently use Simplified Chinese. Other unmatched preferences fall back to English. Existing TypeTest profiles start in Chinese. Your choice stays in `%APPDATA%\TypeTest\ui-language.txt` even when you restore a training backup.

## A first run

1. Try a few keys in the tutorial, then choose **Continue**. Follow the arrows to **Stats**, the **X** key, **Drill in Auto** and **Finish tour**. Press Esc to skip or reopen **Tutorial** later. The tour uses examples and saves no runs or templates.
2. In **Library**, paste a snippet and check its language. Leave out any boilerplate you never type. Choose **Save & practice** to keep results or **Try without saving** for a scratch run. You can also drop UTF-8 source files or Markdown with language-tagged code fences. Changes to the code or its language create a new version.
3. Start with **Guided**, **Ghost**, **Live hints** and **Strict**. Try `f(x);`. After `f(`, the solid closing parenthesis belongs to your editor. Type `x` and skip the parenthesis with Right Arrow or `)`. Gray text is a reference. Only the text in your editor can be selected or copied.
4. Type freely, including filling in a skeleton later, moving lines, using multiple cursors and undoing edits. You can reuse code copied within the current run. The first edit starts the clock. Esc or losing focus pauses practice.
5. Guided practice ends when your text matches. In **Recall**, the reference and live accuracy are hidden. Press Ctrl+Enter to compare. A mismatch shows a diff and leaves personal bests unchanged.

Strict matching keeps spaces, indentation and line breaks after trimming outer blank lines, common indentation and trailing spaces. For C++, loose matching allows optional spaces while preserving line breaks, C++ token boundaries, strings and comments. Flintstroke never runs the code.

## Brackets and comments

Try typing `f(g(` when the target is `f(g(xx));`. The two closing parentheses are already in your editor. The ghost view shows each one at its destination, with a gold outline around the active pair. Type `xx`, move right twice and type the semicolon. As you type, the view keeps up to four lines visible below the caret.

C and C++ templates have a **Type comments** checkbox next to the language selector. It starts checked, including on older templates. Clear it to keep comments as italic reading hints. Whole comment lines take no Enter and have no editable line number. Inline block comments appear after the code. Recall hides all hints.

The setting is saved per template without changing its source or version. The original line numbers still define a range. Only the code you practice counts toward timing, accuracy and automatic drills. If removing comments changes a target, it gets its own personal best. A history retry uses the original conditions. Exporting that exercise omits the skipped comments and starts the file at line 1.

## Error feedback

- **Block errors** stops clearly wrong keystrokes. You can still type a skeleton first.
- **Live hints** marks mistakes immediately. Keep typing or correct them now.
- **End of line** marks errors when the cursor leaves a line. Moving back hides that line’s marks.
- **On finish** hides error marks as you type. A match ends the run automatically. Press Ctrl+Enter to check early.
- **Recall** hides the reference and hints. Press Ctrl+Enter to submit.

## Shortcuts

| Keys | Action |
|---|---|
| Alt + 1 through 5 | Library, Auto Practice, Stats, History, Data & Help |
| Ctrl + K or Ctrl + S | Search or save a template |
| Ctrl + Enter | Start a run, submit Recall or check on finish |
| Esc or Ctrl + R | Pause or resume, or restart this run |
| Ctrl + D | Select the next occurrence |
| Alt + Up / Down | Move a line. Add Shift to duplicate it |
| Enter after a run | Retry or continue to the next task |
| Space, Left, Right | Play or pause a replay, step back or step forward |

## Reading your results

Overall PB tracks your fastest correct time under the same settings, version and line range. Manual PB uses retained manually typed characters per minute and excludes runs with reuse or unknown input. Automatic closers do not count as manual keystrokes. Output CPM uses the target length. WPM is manual CPM divided by five. Accuracy counts input attempts that can be judged.

The standard score is 1000 at 300 output CPM. Growth compares your time with your first correct run under the same conditions. Both are personal estimates. Thinking time and corrections count. Pauses do not. Gaps of two seconds or more break key sequences.

**Stats** separates single keys, chords, sequences, editing actions and snippets. A slow-key ranking needs at least ten samples and eight valid intervals. The five views can overlap. **Auto Practice** selects saved templates based on coverage at first, then uses timing, editing habits and review history. Choose **Full** for whole templates or **Mixed** to include shorter ranges.

## Sharing

- After a successful run, open **Score card** from the result or History. Save or copy a 1200 × 630 PNG. The image shows time, accuracy, output CPM and physical KPS. Its curve estimates output from progress over time. Short runs may have too little data to plot. A record badge requires a faster correct run under the same conditions.
- Personal titles, nickname, date and length start hidden. Built-in example names may be shown. Inspect the preview before sharing. Source, file paths and keystroke logs are excluded from the image.
- To share **code**, select lines in the Library, set the range and choose **.flint**. Review the exact source before saving. A .flint file contains source and practice options, without your library metadata or scores. Drop one file at a time (up to 2 MiB) onto the Library and preview it before practicing or adding it. Files are never executed.

## Local data

Recording is limited to the focused practice editor during active runs. The app leaves your everyday keystrokes and VS Code settings alone. Input sources can be uncertain with unusual layouts, composition or extensive out-of-order edits.

**History** lets you step through a replay or jump to errors and long pauses. The default 32 MiB replay budget covers compressed events and target snapshots. Templates, summaries and exported backups are separate. Removing a replay keeps its summary. Removing a run also removes its results.

**Data & Help** opens the local data folder. The database remains at `%APPDATA%\TypeTest\typetest.db` for compatibility. Close the other version before switching builds. To migrate data, export a backup with every section checked and review the restore preview. Merge keeps local records. Replace overwrites all local training data, including sections left out of the backup. A verified .bak copy is made first. Source-only ZIP files and individual replay exports cannot restore the database. Keep backups private. They can contain source code and keystrokes. Editor preferences and interface language stay local to this installation.

<!-- guide:end -->

## Screenshots

| Choose a snippet | Inspect a run | Share a score |
| --- | --- | --- |
| ![Filter examples by language and level](docs/showcase/examples.png) | ![Look up key timing on a demonstration profile](docs/showcase/stats.png) | ![A score image with an optional demo nickname and length](docs/showcase/score.png) |

[See an example Auto Practice queue](docs/showcase/auto.png) · [How to share a single exercise](docs/flint-format.md)

## Building from source

Use Windows, Node.js 24 and npm 11. The first install downloads dependencies.

```powershell
npm.cmd ci
.\node_modules\.bin\install-electron.cmd
npm.cmd run check
npm.cmd run e2e
npm.cmd start
```

`npm.cmd run package` builds a fresh portable folder under `release/Flintstroke-0.2.1-win-x64/`. To keep an existing build, run `node scripts/package.mjs Flintstroke-local` after building. Set `TYPETEST_EXE` to the absolute path of the packaged executable before running the desktop tests to exercise that package. See [Contributing](CONTRIBUTING.md) for translation conventions and checks.
