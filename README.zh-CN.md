<p align="center">
  <img src="brand/icon-512.png" width="88" height="88" alt="">
</p>

<h1 align="center">钻字取火 · Flintstroke</h1>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong> · <a href="README.ru.md">Русский</a>
</p>

<p align="center">古法编程，亲手敲出火来。用自己的代码，在熟悉的编辑器里离线练打字。</p>

<p align="center">
  <a href="https://github.com/vividStareium/flintstroke/releases/download/v0.2.2/Flintstroke-0.2.2-win-x64-setup.exe"><strong>下载 Windows x64 安装版</strong></a>
  &nbsp;·&nbsp;
  <a href="https://github.com/vividStareium/flintstroke/releases/download/v0.2.2/Flintstroke-0.2.2-win-x64.zip">便携版 ZIP</a>
  &nbsp;·&nbsp;
  <a href="docs/guide/zh-CN.md">使用手册</a>
</p>

![从选择前缀和、跟打代码到生成成绩卡的实机演示](docs/showcase/flintstroke.gif)

*26 秒实机演示，使用内置 C++ 样例和自动化输入。*

## 哪几行总让你停下来？

树状数组早就会写了，偏偏每次敲到 `i += i & -i` 都要停一下。把平时用的那份代码存进模板库，选中循环那几行，单独练几轮。等手指跟上了，再藏起原文，从头默写一遍。

- **按自己的顺序写。** 先敲大括号，再回头填函数体。Monaco 编辑器支持自动配对、多光标、整行移动和撤销，还能导入部分 VS Code 设置。
- **决定要看多少提示。** 让灰色原文留在光标下方，或把它放在旁边对照。切换到默写模式就能收起原文。练 C 和 C++ 时，可以保留注释作提示，跳过注释的输入。
- **看清时间花在哪儿。** 对比相同条件下的正确完成用时、准确率和速度。回放上次练习，或从热图点开一个键，查单键、组合键、连续按键、编辑操作和代码片段的耗时。
- **让下一轮练到慢键。** 自动训练先尽量覆盖不同按键，积累样本后再从你的模板库中挑题。可以只练完整模板，也可以混入短片段。

下面这次示例练习里，右方向键按了 24 次，中位耗时 **157 毫秒**。每次遇到自动补出的 `]`，练习者都习惯按右方向键跳过。于是自动训练挑出了一段反复访问数组元素的代码。

| [在热图里查看一个键](docs/showcase/stats.png) | [看看自动训练为什么选这道题](docs/showcase/auto.png) |
| --- | --- |
| ![选中右方向键后显示的耗时分布](docs/showcase/stats.png) | ![自动训练队列与代码预览](docs/showcase/auto.png) |

## 第一次练习

1. **打开程序。** 安装后在开始菜单搜索「Flintstroke」。便携版请先完整解压，再双击 `Flintstroke.exe`。
2. **先试试手感。** 点「示例 → 前缀和 → 立即试打」。20 份内置示例都可以试打，试打成绩不会写入历史。
3. **换成自己的代码。** 在「模板库」粘贴代码，或拖入源文件、Markdown 文档。选好要练的行，点「保存并开练」。第一次编辑时才开始计时。

支持 C++、C、Python、Java、JavaScript、TypeScript、Go、Rust、C# 和纯文本。所有语言都能严格匹配。C++ 还支持宽松匹配，可以忽略不改变词法结构的可选空格。

## 下载与数据

[0.2.2 发布说明与 SHA-256 校验值](https://github.com/vividStareium/flintstroke/releases/tag/v0.2.2) · [版本记录](CHANGELOG.md)

两个 Windows x64 版本均未签名，Windows 可能提示发布者未知。安装版仅安装到当前账户，便携版解压即可用。两者共用 `%APPDATA%\TypeTest` 下的训练库。卸载后仍保留模板和成绩。

程序只在有效训练期间、编辑器获得焦点时记录操作，不执行导入的代码。[成绩卡](docs/showcase/score.png)不含源码和按键明细。[.flint 练习文件](docs/flint-format.md)会包含你选中的代码。

## 参与项目

欢迎[反馈问题](https://github.com/vividStareium/flintstroke/issues/new/choose)、改进翻译或[从源码构建](CONTRIBUTING.md)。复现问题时请使用精简的示例，避免上传私人模板和备份。
