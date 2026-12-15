<p align="center">
  <img src="brand/icon-512.png" width="88" height="88" alt="">
</p>

<h1 align="center">Flintstroke</h1>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ru.md">Русский</a>
</p>

<p align="center">An offline typing trainer for programmers. Practice your own code in a real editor.</p>

<p align="center">
  <a href="https://github.com/vividStareium/flintstroke/releases/download/v0.2.2/Flintstroke-0.2.2-win-x64-setup.exe"><strong>Install for Windows x64</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/vividStareium/flintstroke/releases/download/v0.2.2/Flintstroke-0.2.2-win-x64.zip">Portable ZIP</a>
  &nbsp;·&nbsp;
  <a href="docs/guide/en.md">User guide</a>
</p>

![Choose a prefix sum example, follow the ghost text, and open a score card](docs/showcase/flintstroke.gif)

*26 seconds of scripted input on a built-in C++ example.*

## Practice the part that slows you down

You can write a Fenwick tree from memory, but you always pause at `i += i & -i`. Save the function once, select the loop, and practice just those lines. When you're ready, hide the reference and try the whole function again.

- **Edit in any order.** Type both braces first, fill in the body, move lines and undo. The Monaco editor supports automatic pairs, multiple cursors and selected VS Code settings.
- **Choose how much to see.** Follow a gray reference right under the caret, put the original beside your code, or switch to Recall. C and C++ comments can stay visible as hints.
- **Find the pause.** Compare correct completion times, accuracy and typing speed. Replay a run or inspect individual keys, chords, sequences, editing actions and snippets.
- **Build your next drill.** Auto Practice starts with broad coverage. As you log more runs, it picks whole templates or shorter passages from your library that exercise slow keys.

In this sample run, the median time for the right arrow was **157 ms** across 24 presses. Auto Practice picked a snippet with repeated subscripts because the player used that key to move past each closing bracket.

| [Inspect a key in Stats](docs/showcase/stats.png) | [See why Auto Practice chose a drill](docs/showcase/auto.png) |
| --- | --- |
| ![Keyboard heatmap with the right arrow selected](docs/showcase/stats.png) | ![Training queue and code preview](docs/showcase/auto.png) |

## Get started

1. **Open Flintstroke.** Use the Start menu after installation, or extract the entire ZIP and run `Flintstroke.exe`.
2. **Try a sample.** Choose **Examples → Prefix sums → Practice now**. All 20 examples are available without saving a result.
3. **Bring your code.** Paste a snippet into **Library** or drop a source file or Markdown document. Pick the lines you want, then choose **Save & practice**. The clock starts on your first edit.

Practice C++, C, Python, Java, JavaScript, TypeScript, Go, Rust, C# or plain text. All support strict matching. C++ also has a token-aware mode that tolerates optional spaces.

## Downloads and data

[Version 0.2.2 and SHA-256 checksums](https://github.com/vividStareium/flintstroke/releases/tag/v0.2.2) · [Changelog](CHANGELOG.md)

Both Windows x64 builds are unsigned. Windows may show an unknown publisher warning. Setup installs for your Windows account. The ZIP runs from its extracted folder. Both use the same local library in `%APPDATA%\TypeTest`, which stays on disk after uninstall.

Flintstroke records input only while the practice editor is focused during an active run. It never runs your code. A [score card](docs/showcase/score.png) omits source and keystrokes. A [.flint exercise](docs/flint-format.md) includes the code you select.

## Contributing

See the [build and translation guide](CONTRIBUTING.md) or [report an issue](https://github.com/vividStareium/flintstroke/issues/new/choose). Please use a small reproducible example and keep personal templates and backups private.
