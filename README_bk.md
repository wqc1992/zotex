# Zotex: 在 VS Code 中引用引用和管理 Zotero 中的文献

这是一个 Zotero 引用插件，可让你在 VS Code 中方便地引用和管理 Zotero 中的文献。它支持多种文件格式，并可自动导入 Bib 文件（例如 `ref.bib`）。

## 功能介绍

## 设置介绍

## 版本说明

### 支持多种文件格式

- 支持在 Markdown、Pandoc 和 LaTeX 文件中插入文献引用。
- 支持多种引用格式，例如 Pandoc 的 `[@citekey]`、LaTeX 的 `\cite{citekey}`、Markdown 脚注 `[^citekey]` 等。
- 支持将剪贴板内容作为 Markdown 超链接插入，例如 `[^wbndRgHX]: <keyContent>`，其中 `keyContent` 为剪贴板内容，引用键自动生成。
- 在 Zotero 中打开当前引用的文献条目。

### 自动导入 Bib 文件

- 根据引用键（citekey）自动导入 Bib 条目，无需提前批量导出文献，使用更加灵活。

## 使用方法

### 在 LaTeX/Pandoc 中添加引用

- 打开命令面板（`command + shift + P`），输入 `Zotex: Add Citation` 并按回车。
- 在 Zotero 引用选择器中选择要引用的文献条目。
- 插件会根据当前文档的文件扩展名自动选择合适的引用格式，例如 LaTeX 使用 `\cite{citekey}`，Pandoc 脚注使用 `[@citekey]`。

> 提示：此操作不会自动导入 Bib 条目。如果需要自动导入，请使用下面的方法。

### 在 LaTeX/Pandoc 中插入引用并自动导入 Bib 条目

- 打开命令面板（`command + shift + P`），输入 `Zotex: Cite and Create Bibliography for Latex/Pandoc` 并按回车。

### 清理多余 Bib 条目并检查缺失引用

打开已保存的主 TeX 文件，在命令面板运行 `Zotex: Clean Bib and Check Missing Citations（清理多余条目并检查缺失引用）`。

- 使用 `Zotex: Set Current Workspace Bib Path` 指定的 Bib 文件；尚未指定时会提示输入路径。
- 扫描当前 TeX 文件及通过 `\input{...}`、`\include{...}` 引入的子文件，使用已打开文档的最新内容，忽略注释和常见逐字环境中的引用。
- 删除 Bib 中未被引用的条目；删除前在原文件旁生成带时间戳的 `.bak` 备份。保留剩余条目的原始格式及 `@string`、`@preamble`、`@comment`，并保留 `crossref`、`xref`、`xdata`、`related`、`entryset` 依赖的条目。
- 对 Bib 中缺失的引用键显示警告，完整删除和缺失列表记录在输出面板的 `Zotex: Bib 检查` 中；不会自动从 Zotero 补齐。
- 支持内置常用引用命令及 `zotex.latexCitationCommand` 指定的命令；`\nocite{*}` 会保留所有条目。发现不支持的引用命令、部分文件导入语法或解析错误时停止清理。
- Bib 有未保存修改时停止清理。此操作不需要连接 Zotero；请从主文件运行，避免清理其他章节仍需要的条目。复杂 TeX 宏和条件编译不属于完整支持范围。

### 自定义 LaTeX 引用命令

在 VS Code 设置中搜索 `Zotex: Latex Citation Command`，或在 `settings.json` 中添加：

```json
"zotex.latexCitationCommand": "citep"
```

默认值为 `cite`。请填写命令名称，例如 `citep`、`citet`、`textcite`、`autocite` 或 `citep*`，不要包含 `{}`。命令开头的反斜杠可省略；如果需要填写，在 JSON 中应写为 `"\\citep"`。设置更改后会在下一次插入时生效，包括同时创建参考文献条目或引用 Zotero 当前所选条目的命令。插入多篇文献时会生成类似 `\citep{key1, key2}` 的内容。当光标位于可识别的引用中时，新引用键会追加到该引用中，并保留原有命令。Markdown 引用仍使用原有格式。LaTeX 文档需要加载提供所选命令的宏包，或自行定义相应宏。

### 在 Markdown 中插入脚注

- 打开命令面板（`command + shift + P`），输入 `Zotex: Cite and Create Bibliography for Markdown` 并按回车。

示例：

> [^andrychowicz2018hindsight][^andrychowicz2018hindsight]: Andrychowicz, M., Wolski, F., Ray, A., Schneider, J., Fong, R., Welinder, P., McGrew, B., Tobin, J., Abbeel, P., & Zaremba, W. (2018). Hindsight Experience Replay (arXiv:1707.01495). arXiv. https://doi.org/10.48550/arXiv.1707.01495

### 将剪贴板内容作为超链接插入 Markdown

- 打开命令面板（`command + shift + P`），输入 `Zotex: Add Hyperlink Citation` 并按回车。

### 在 Zotero 中打开当前引用的文献

- 打开命令面板（`command + shift + P`），输入 `Zotex: Open in Zotero` 并按回车。

### 键盘快捷键

- 按 `ctrl+s` 打开 Zotero 引用选择器并插入引用。
- 默认情况下，按 `ctrl+alt+s` 可直接插入 Zotero 客户端当前所选条目的引用，并自动导入 Bib 条目，无需打开 Zotero 引用选择器。

## 使用要求

需要安装 Zotero 及 Better BibTeX 扩展。建议同时安装 LaTeX 编辑器扩展，例如 LaTeX Workshop。

## 扩展设置

如果扩展通过 `zotex.configuration` 扩展点添加了 VS Code 设置，请在此处说明。

例如：

本扩展提供以下设置：

- `zotex.serverUrl`：Zotero 服务器的 URL。
- `zotex.bibliograpyStyle`：参考文献样式的 URL，参见 https://www.zotero.org/styles。
- `zotex.defaultBibName`：默认 Bib 文件名。
- `zotex.latexCitationCommand`：LaTeX 引用命令名称（默认值为 `cite`）。
- `zotero.minimizeAfterPicking`：选取引用后最小化所有 Zotero 窗口。

## 已知问题

## 版本说明

更新扩展时提供版本说明，有助于用户了解变更。

### 0.0.1

Zotex 首次发布。

### 0.0.2

完善 README.md。

### 0.0.3

修复与 `minimizeAfterPicking` 有关的菜单问题。此功能需要 Zotero BBT 扩展构建版本 4926 或更高版本。

### 1.0.0

修复向 `\cite[]{}` 中插入引用不正确的问题。

### 1.0.1

修复导出 BibLaTeX 时覆盖原有 Bib 条目的问题。

### 1.0.2

新增 `Flush BibLaTex` 命令，可强制刷新 Bib 条目，并进行覆盖和排序。

### 1.0.3

更新图标。

### 1.0.4

新增对嵌套文档中文献条目导出的支持。

### ...

### 1.0.7

修复引用键包含特殊字符（例如 `-`）时导入不正确的问题。

### 1.0.8

修复引用键包含特殊字符（例如 `-`）时无法使用 `Open in Zotero` 的问题。

### 1.0.9

修复无法向 `ref.bib` 添加 BibLaTeX 条目的问题。

### 1.0.10

新增对 Natbib 其他引用命令的支持。

---

**祝使用愉快！**
