# Zotex

Zotex 在 VS Code 的 LaTeX 文档中插入 Zotero 引用。两条命令都会根据当前 TeX 文档自动识别文献库路径和导出格式，追加缺少的条目。文件不存在时自动创建。请在 LaTeX 中加载所需的引用宏包并指定文献库。

本项目基于 [RayKr/zotex](https://github.com/RayKr/zotex) 修改。

## 使用方法

安装并启动 Zotero，确保已安装 Better BibTeX。先保存当前 `.tex` 文件，将 VS Code 编辑器语言模式设为 LaTeX，在命令面板中搜索 `Zotex`。

| 命令 | 默认快捷键 | 功能 |
| --- | --- | --- |
| Zotex: Add Citation | `Ctrl+Z` | 打开 Zotero 选择器，插入所选文献的引用。 |
| Zotex: Add Zotero Selected Citation | `Ctrl+S` | 直接引用 Zotero 客户端中当前选中的文献。 |

这两个快捷键仅在 LaTeX 编辑器中生效，可能与撤销、保存冲突。可在 VS Code「键盘快捷方式」中搜索 `Zotex`，修改或移除按键绑定。

默认插入 `\cite{smith2024}`。一次选取多篇文献时，插入 `\cite{smith2024, lee2025}`。取消选择会静默退出。文献选择没有倒计时，选定后导出 Bib 条目最多等待 30 秒。

## 追加引用

光标在引用命令内部、紧贴命令两侧，或与命令之间只有普通空格时，插件会合并引用键并去重。相邻引用之间没有字符或只有普通空格，且命令名、星号和可选参数相同时，会合并为一个命令。先按原文顺序保留已有引用键，再追加新键。命令或可选参数不同则分开保留，追加到较近的一侧，等距时优先左侧。标点、文字、换行和制表符都会阻止合并。

以下示例用 `|` 表示光标，假设本次选择了文献 B。

```text
插入前                   插入后
|\cite{A}                \cite{A, B}
\cite{A}|                \cite{A, B}
\cite{A}   |             \cite{A, B}   （原有空格保留）
\citep[第 2 页]{A, |}    \citep[第 2 页]{A, B}
\cite{A, B|}             \cite{A, B}
\cite{A}。|              \cite{A}。\cite{B}
```

例如，原文为 `\cite{A, B} \cite{B, C}`，本次选择 C 和 D。无论光标在这组引用之前、之间、之后或命令内部，结果都是 `\cite{A, B, C, D}`。去重仅作用于本次合并的引用，不影响正文其他位置。即使引用键已经在正文中，插件仍会补齐文献库中缺少的条目。

## 自动识别文献库

Zotex 每次插入引用时读取当前编辑器中的 TeX 内容，无需绑定文件。相对路径以当前 TeX 文件所在目录为基准。

| 当前文档中的声明 | 写入目标 | 自动导出格式 |
| --- | --- | --- |
| `\bibliography{ref}` | `ref.bib` | BibTeX |
| `\bibliography{../ref}` | 上一级目录的 `ref.bib` | BibTeX |
| `\addbibresource{bib/papers.bib}` | `bib/papers.bib` | BibLaTeX |
| 无文献库声明，也无相关宏包 | `zotex.defaultBibName`，默认为 `ref.bib` | BibTeX |

例如，独立编译的 `main.tex` 写 `\bibliography{ref}`，`supplementary/supp.tex` 写 `\bibliography{../ref}`，两份文档就会共用项目根目录下的 `ref.bib`。如果两份文档都写 `\bibliography{ref}`，则各自使用所在目录下的 `ref.bib`。

- 每份文档仅支持一个文献库。若声明了多个不同的 Bib 文件，插件会提示并取消本次插入，不修改正文或文献库。
- 自动模式下，使用 `\bibliography` 或加载 `natbib` 时优先采用 BibTeX。只有在两者都未出现，且使用了 `\addbibresource` 或加载了 `biblatex` 时，才采用 BibLaTeX。没有格式线索时默认使用 BibTeX。
- 插件忽略 `%` 注释和常见逐字环境，只扫描当前文件，不追踪主文件或 `\input`、`\include`。请使用明确的本地路径，插件不展开 TeX 宏或判断条件编译分支。

插件只请求目标文献库中缺少的引用键。若导出结果缺少所需条目、包含重复键或与已有键冲突，插件会停止写入。若 Bib 文件有未保存的修改，请先保存。导出或写入失败时，插件会提示并取消本次正文插入。若条目已写入但正文插入失败，提示会列出已更新的 Bib 文件，重试时会跳过已有条目。

## 设置

在 VS Code 设置中搜索 `zotex`，或在 `settings.json` 中配置。以下示例将新引用改为 `\citep{...}`。

```json
{
  "zotex.latexCitationCommand": "citep",
  "zotex.defaultBibName": "ref.bib",
  "zotex.bibliographyPackage": "auto",
  "zotex.serverUrl": "http://localhost:23119",
  "zotex.minimizeAfterPicking": false
}
```

- `zotex.latexCitationCommand` 默认为 `cite`，支持按工作区文件夹配置。可填写 `citet`、`textcite`、`autocite`、`citep*` 等命令名，省略花括号和引用键。开头的反斜杠可省略，在 JSON 中保留时写作 `"\\citep"`。
- 追加引用时识别当前配置的命令以及 `cite`、`citet`、`citep`、`citet*`、`citep*`、`citeauthor`、`citeyear`，保留原命令和可选参数。
- `zotex.defaultBibName` 仅在当前文档没有声明文献库时使用，默认为 `ref.bib`。相对路径以当前编辑的 TeX 文件所在目录为基准，例如子章节可设置为 `../ref.bib`。也可使用绝对路径，目标目录需已存在。
- `zotex.bibliographyPackage` 默认为 `auto`。也可在下拉菜单中选择 `bibtex` 或 `biblatex`，强制指定新增条目的导出格式，路径仍自动识别。修改设置不会转换已有条目。
- `zotex.serverUrl` 为 Zotero 服务地址，默认如上。插件自动追加 `/better-bibtex`。
- `zotex.minimizeAfterPicking` 控制选取文献后是否最小化 Zotero，默认关闭。

## 开发和打包

使用 Node.js 和 Yarn Classic 1.22.22。完整测试会编译插件、运行 ESLint，并通过模拟的 VS Code 编辑器和本机临时 HTTP 服务验证引用与文件读写。无需启动 Zotero。仅检查 LaTeX 解析时，可运行 `node --test scripts/test-latex.cjs`，无需启动 HTTP 服务。

```bash
yarn install --frozen-lockfile
yarn test
yarn run package
```

安装 `@vscode/vsce` 后，运行 `yarn vsce:package` 即可自动构建并生成 VSIX，无需提前运行 `yarn run package`。在 VS Code 扩展面板中选择「从 VSIX 安装…」即可安装。
