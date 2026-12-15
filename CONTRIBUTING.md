# Contributing to Flintstroke

[简体中文指南](#中文贡献指南) · [English guide](docs/guide/en.md) · [中文使用说明](docs/guide/zh-CN.md) · [Русский](docs/guide/ru.md)

## Local setup

Use Windows with Node.js 24 and npm 11. Commit the lockfile when dependencies change. Install the Electron runtime once after installing packages.

```powershell
npm.cmd ci
.\node_modules\.bin\install-electron.cmd
npm.cmd run check
npm.cmd run e2e
npm.cmd start
```

`check` validates catalogs, checks TypeScript, runs unit tests and builds the two renderer entries. Desktop tests run the built app with isolated, disposable profiles. Two upgrade tests use historical local builds and skip when those folders are absent. To test a portable build, set `TYPETEST_EXE` to its absolute executable path. Clear that variable before returning to the development build.

## Building Windows downloads

Use PowerShell 7, x64 Node.js and [Inno Setup 7](https://jrsoftware.org/inno-setup/downloads). Start in a clean checkout after `npm.cmd ci` and the Electron runtime installation above. Set `-CompilerPath` to the full path of `ISCC.exe` if it is outside your PATH.

```powershell
npm.cmd run package
./scripts/installer.ps1
./scripts/portable.ps1
```

The scripts write the application directory, installer, portable archive and SHA-256 files under `release/`. They refuse to overwrite an existing build. To build only the portable version, skip the installer step. To test a second directory after rebuilding the renderer, run `node scripts/package.mjs Flintstroke-local`.

The default build is unsigned. To sign a new version, run the installer step with `-CertificateThumbprint` and a trusted code signing certificate in `CurrentUser\My` with access to its private key. Supply `-SignToolPath` if the Windows SDK's [SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool) is outside your PATH. This signs the launcher before archiving it, then signs the uninstaller and installer through Inno Setup. The process requests a SHA-256 timestamp and checks the signer. Keep certificates, keys and credentials out of the repository.

Run `./scripts/test-installer.ps1` on a **disposable Windows account**. It installs twice in a unique directory, checks Start and uninstall registration, compares all application files, runs desktop tests and verifies removal. It refuses to replace an existing installation. [Windows CI](.github/workflows/checks.yml) uses a fresh runner and never publishes the downloads.

## Translating the interface

Start in [locales](locales). A wording change in a supported language usually touches one JSON file. Match the existing key, keep all `{{variables}}` and use UTF-8. Write plain text. Keep markup, icons and keyboard behavior in code. The only rich emphasis in the tour uses paired `{{start}}` and `{{end}}` markers controlled by the component.

| Catalog | Scope |
| --- | --- |
| `common`, `units` | Navigation, shared controls, plurals and counts |
| `library`, `practice`, `auto` | Imports, editing, training, results and selection reasons |
| `stats`, `history` | Analysis, personal bests, replay controls and filters |
| `data`, `native` | Data management, IPC errors and dialog filter names |
| `studio` | Examples, editor preferences, exercise exchange and score cards |
| `tour` | Tutorial examples, explanations and guided actions |

The English catalog defines the message keys. Adjust a message in all locales if its variables change. For example, `tr('units.lines', {count})` maps to `lines_one` and `lines_other` in English, and only `lines_other` in Simplified Chinese. Let `Intl.PluralRules` decide the categories. Keep sentences together so translators can reorder the variables. Avoid translated text as a selector, key, sort order or stored value.

```powershell
npm.cmd run format:i18n
npm.cmd run check:i18n
npm.cmd run check
npm.cmd run e2e -- e2e/i18n.spec.ts
```

Formatting updates the catalog and its supporting files. Inspect the diff. The [checker](scripts/check-i18n.mjs) catches missing, extra, empty or duplicate messages, mismatched placeholders, incorrect plural categories and embedded markup. It also flags Chinese and Cyrillic literals in UI source outside the documented v1 compatibility file. Reviewers still need to check meaning, English literals in code and layout.

## Adding an interface language

1. Add a canonical BCP 47 code, native `name`, unique short `badge` (one to three letters or digits) and formatting `locale` to [languages.json](locales/languages.json). Order determines the [menu](src/i18n/menu.ts) and first regional match. Both windows build their menus from this registry. English is the fallback.
2. Copy [the English catalogs](locales/en) into the matching directory. Translate each message, including native errors. Adjust plurals for the new locale. Russian, for example, uses `_one`, `_few`, `_many` and `_other`. The renderer embeds registered folders eagerly. The package includes the files used by the main process.
3. When adding a feature catalog, create it in every language and add its English type to [i18next.d.ts](src/i18n/i18next.d.ts). The TypeScript check catches stale lookups.
4. Review the [editor adapter](src/i18n/monaco.ts), fonts and text direction. For supported Monaco packs add a module in [editor-languages](src/i18n/editor-languages) named after your registered code. Follow [the Russian example](src/i18n/editor-languages/ru.ts). Unavailable editor packs use English.
5. Add a short `README.<code>.md` homepage and a `docs/guide/<code>.md` [user guide](docs/guide/en.md). Include a launch paragraph naming `Flintstroke.exe`. The [packager](scripts/release-layout.mjs) converts the guide to plain text and copies the launch paragraph into the top-level README. Use simple headings, paragraphs and lists that read well offline.
6. Exercise first launch and restart, a dirty draft, the tutorial, a completed run, History and a backup preview. Check 960 × 640, 1200 × 720 and 1440 × 900, keyboard focus, each feedback option and long labels. Use synthetic code and data for screenshots.

## Supporting a code language

1. Add a stable language ID, label, file extensions and fenced Markdown aliases to [the code registry](electron/code-languages.json). The first extension is the canonical source export suffix. Keep `cpp` as the fallback for legacy rows that predate language IDs.
2. Wire the bundled Monaco grammar and editing rules in [the editor](src/editor.ts). Keep them offline. Test pairs, Enter, tabs, comments, and both reference panes with a minimal snippet. The strict matcher is the default. C++ loose matching depends on C++ tokens and must stay isolated.
3. Add tests for file and Markdown detection, old and new template versions, source ZIP, [exercise files](docs/flint-format.md) and a full run. Test the registry in [studio.test.ts](tests/studio.test.ts) and [studio.spec.ts](e2e/studio.spec.ts). Use only small, redistributable examples.
4. If an example is added, update [the example set](src/examples.ts) and the `studio` catalog in all interface languages. Check the user guides and gallery totals.

## Engineering boundaries

- Translate at render time. Keep comparison, timing, scoring, recommendation and storage independent of the UI language. [schema-v1.ts](src/schema-v1.ts) contains fixed values already stored in user databases. Add stable identifiers for new data.
- The main process validates language codes and owns [the preference](electron/language.cjs). Only error codes cross the storage error boundary. Use [errorText](src/i18n/errors.ts) to convert known errors to messages.
- Keep template text, user labels and replay content intact. Interpolation escapes values by default for HTML. Plain text must be inserted with `textContent` or escaped once with `html()` at the HTML boundary.
- Use the page controller's `localize` method to render the current state. Keep live editors connected with [redraw](src/i18n/redraw.ts). Test selection and undo across a switch. The isolated tutorial receives only its own examples and the language code.
- Keep reviews scoped. Include the commands run and screenshots for visible changes. Exclude personal code, exports, real keystroke logs, DB files, local paths and generated executables. [Windows CI](.github/workflows/checks.yml) runs the checks without publishing a build.

## 中文贡献指南

改译文通常只动 [locales/zh-CN](locales/zh-CN) 或 [locales/en](locales/en) 里的一个文件。按功能找词条。保留 `{{变量名}}`，可以根据语序移动变量。按钮要短，解释用完整句子。快捷键、代码、模板名和用户写的分类保持原样。示例中「跟打练习」对应 Guided，「默写」对应 Recall，「原位幽灵」对应 Ghost，「实战纪录」对应 Overall PB，「纯手打纪录」对应 Manual PB。

- 新增文案时在各语言的同名文件里增加键。英文按 `_one`、`_other` 区分单复数，中文只有 `_other`，俄语还会用到 `_few` 和 `_many`。在页面里调用 `tr('units.lines', { count })` 等带类型检查的键。新增功能文件时同步登记类型。
- 加语言时在 [languages.json](locales/languages.json) 注册语言代码、自称、1 至 3 个字符的唯一短码和区域格式，复制英文目录再翻译。菜单和离线资源自动注册。检查复数、长文本与键盘操作。如有 Monaco 语言包，参照[俄语示例](src/i18n/editor-languages/ru.ts)接入。
- 界面语言与代码语言分别注册。新增代码语言时，先看[语言注册表](electron/code-languages.json)，再接入离线 Monaco 语法和严格训练。测试导入、配对、缩进、回放、备份和练习交换。
- 英文首页为 `README.md`。其他界面语言添加 `README.<代码>.md` 和 `docs/guide/<代码>.md`，手册中保留含 `Flintstroke.exe` 的启动段落。打包时自动生成根目录说明与对应语言的 `docs/<代码>/README.txt`。
- 旧库里已有的值集中在 [schema-v1.ts](src/schema-v1.ts)。界面只在展示时翻译。切换语言不应改变计时、分数、自动选题结果、备份格式或用户代码。
- 在 Windows 上按上面的命令安装、格式化和验证。改界面时用合成样例检查三档窗口尺寸，确认草稿、选区、撤销、回放时间点和教程步骤仍然可用。提交说明里写清测试结果。截图里避免出现本机路径、私人模板和真实按键记录。
