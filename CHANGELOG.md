# Changelog

## 0.2.2 · Windows x64

- Added a per-user Windows installer with a Start menu shortcut, optional desktop shortcut and a Windows uninstall entry. The portable ZIP remains available. Both editions use the same local training data.
- Reworked the English, Simplified Chinese and Russian homepages. Each [user guide](docs/guide/en.md) now ships with both downloads and covers launch, updates, removal and backups.
- Added installer checks, SHA-256 files and an opt-in Authenticode build step. The 0.2.2 downloads are unsigned.

## 0.2.1 · Windows x64

- Fixed missing and duplicated delimiters in nested calls, subscripts and adjacent blocks. The ghost view keeps the active pair outlined, distinguishes remaining punctuation and makes room for four lines below the caret.
- Fixed a closing brace disappearing after indentation and extra hints when using different spacing in C++ loose mode.
- Added **Type comments** for each C or C++ template. Turn it off to keep comments as read-only hints while practicing code. The original stays intact. Matching, progress, personal bests, automatic drills, retries and exercise exports respect the effective target.
- Updated the English, Simplified Chinese and Russian interfaces and offline guides.

## 0.2.0 · Windows x64

### Practice

- Pick one of 20 built-in examples or import your own code. Trial runs leave your library, history and training queue unchanged.
- Practice C++, C, Python, Java, JavaScript, TypeScript, Go, Rust, C# and plain text. Every language supports strict matching. Optional token-aware loose matching stays specific to C++.
- Adjust editor typography, indentation, cursor and automatic pairs. Review a supported subset of local VS Code settings before applying them. Create a separate draft when converting indentation.

### Sharing

- Export or copy a 1200 × 630 score card after a successful run. Personal details start hidden.
- Preview, export and open one [.flint exercise](docs/flint-format.md) at a time. It includes the selected source code and practice options.

### Compatibility

- Keep using the local TypeTest database. Earlier templates and runs without a language retain their C++ behavior and score groups. Changing a template’s code or language creates a new version.
- Editor preferences belong to the local machine. Restoring a training backup preserves these settings and the interface language.
- Windows packages include English, Simplified Chinese and Russian guides. Close older versions before opening the new build.

## 0.1.0 · Previous local builds

- Adopted the names Flintstroke and 钻字取火.
- Added an interactive tour, ghost and split practice, recall, automatic drills, five levels of input analysis, replay and local backups.
- Added a language menu and localized the desktop app in English, Simplified Chinese and Russian.
