# Zotex

Zotex 是一个在 VS Code 中引用和管理 Zotero 文献的插件，支持 LaTeX、Pandoc 和 Markdown，可插入文献引用、导入 Bib 条目、插入 Markdown 脚注，并检查 TeX 引用与 Bib 文件是否一致。

本插件基于 [RayKr/zotex](https://github.com/RayKr/zotex) 修改，在原有功能基础上增加了自定义 LaTeX 引用命令、删除多余 Bib 条目和提示缺失引用等功能。

使用文献选择、导出和参考文献生成功能前，请安装并启动 Zotero，同时安装 Better BibTeX 扩展。Bib 本地清理和剪贴板链接插入不需要连接 Zotero。LaTeX 文档需自行加载提供引用命令的宏包。

## 功能介绍

打开命令面板（Windows/Linux：`Ctrl+Shift+P`；macOS：`Cmd+Shift+P`），搜索 `Zotex:` 选择相应命令。下文中的引用键（citekey）指 Better BibTeX 为文献生成的标识，例如 `smith2024`。

### `Zotex: Add Citation`

打开 Zotero 引用选择器，将所选文献的引用键插入当前文档。

- LaTeX 默认插入 `\cite{smith2024}`，可通过 `zotex.latexCitationCommand` 更改命令。
- Markdown/Pandoc 插入 `[@smith2024]`；多篇文献使用 `[@key1; @key2]`。
- 光标位于可识别的已有引用中时，将新引用键追加到该引用中，保留原有命令。
- 此命令只插入引用，不写入 Bib 文件。

### `Zotex: Add Zotero Selected Citation`

直接插入 Zotero 客户端当前所选文献的引用，不打开引用选择器。引用格式和追加行为与 `Zotex: Add Citation` 相同，也不会写入 Bib 文件。

### `Zotex: Cite and Create Bibliography for LaTeX/Pandoc`

通过 Zotero 引用选择器选取文献，在当前文档中插入引用，并将对应的 Bib 条目追加到指定的 `.bib` 文件中。

已存在于 Bib 文件中的引用键会被跳过。使用前需保存当前文档；每个 TeX 首次执行此类操作时会提示绑定 Bib 文件，后续切换 TeX 会自动使用各自的绑定。取消绑定输入会停止本次操作，不插入引用或修改 Bib。

### `Zotex: Add Zotero Selected Citation and Bibliography`

直接引用 Zotero 客户端当前所选文献，同时将 Bib 文件中尚未包含的条目追加到文件中。适合先在 Zotero 中选好文献，再回到编辑器插入的场景。

### `Zotex: Cite and Create Bibliography for Markdown`

通过 Zotero 引用选择器选取文献，在 Markdown 光标位置插入脚注引用，并在文档末尾添加格式化的参考文献文本。例如：

```markdown
正文中的引用[^smith2024]

[^smith2024]: Smith, J. (2024). 文献标题……
```

参考文献文本的样式由 `zotex.bibliograpyStyle` 控制。此命令将参考文献写入 Markdown 文档，不生成 `.bib` 文件。

### `Zotex: Add Hyperlink Citation`

将剪贴板中的链接作为 Markdown 脚注插入：光标处插入随机生成的脚注标记，文档末尾添加对应链接。例如：

```markdown
正文中的链接[^Ab12Cd34]

[^Ab12Cd34]: <https://example.com>
```

此命令用于 Markdown；剪贴板为空时会提示。

### `Zotex: Open in Zotero`

根据编辑器中选中的引用键，在 Zotero 中打开对应文献。没有选中文本时，尝试使用光标所在位置的引用键。建议仅选中引用键本身，例如 `smith2024`。

### `Zotex: Bind Bib to Current File（绑定或修改 Bib）`

为当前 TeX 绑定或更换 Bib 文件，例如 `main.bib`、`../references.bib` 或绝对路径。相对路径以触发命令的文档目录为基准解析。原命令 ID `zotex.setWorkspaceBibPath` 保留，已有自定义快捷键可继续使用。

TeX–Bib 关系按文件路径保存在当前工作区状态中，重启 VS Code 后仍可使用。正文 `main.tex` 可以绑定 `main.bib`，独立附件 `appendix.tex` 可以绑定 `appendix.bib`；切换文档后不需要重新选择。导入、导出、刷新和清理均使用当前 TeX 的绑定。旧版工作区 Bib 路径仅作为首次输入的建议，不会自动绑定到新文档。

首次插入引用并修改 Bib、导出、刷新或清理时，如果当前 TeX 尚未绑定，也会显示相同提示。仅插入引用或 Markdown 文献脚注等不操作 Bib 文件的命令不会触发绑定。

允许多个 TeX 绑定同一个 Bib。绑定时会提示已有共享文档，并说明 Clean Bib 会合并这些文档的引用、对子文件去重，再统一清理一次。请为所有共享文献库的独立主 TeX 建立绑定后再清理。子文件不会因为被 `\input` 或 `\include` 引入就自动建立绑定；在其中触发写入时仍需明确选择目标 Bib。

此命令在 Markdown 中仍用于设置原有的工作区 Bib 路径，Markdown 不参与 TeX 绑定列表及共享清理。绑定没有自动同步到其他工作区，也不解析 TeX 中的 Bib 声明；文件重命名或移动后，应重新绑定并移除旧记录。

### `Zotex: Show Bib Bindings（查看文献库绑定）`

列出当前工作区所有 TeX–Bib 绑定，显示每个 Bib 的共享文档数量。选择记录可查看完整路径并解除绑定，也可用来清理已移动或删除的 TeX 的旧绑定。

### `Zotex: Unbind Bib from Current TeX（解除当前 TeX 绑定）`

解除当前 TeX 与 Bib 的对应关系，不删除文档或 Bib 文件。下次执行需要操作 Bib 的命令时，将重新提示绑定。修改当前绑定可直接运行 `Zotex: Bind Bib to Current File（绑定或修改 Bib）`。

### `Zotex: Export Bib`

扫描当前 TeX 文档及其通过 `\input{...}` 引入的子文件，收集可识别引用命令中的引用键，从 Zotero 获取 Bib 文件中缺少的条目并追加。

此命令保留已有条目，包括正文中已不再引用的条目；已有引用键对应的内容不会重新获取。使用前需保存当前文档；首次运行时需为此 TeX 绑定 Bib。

### `Zotex: Export Bib (flush with overwritting and sorting)`

收集当前 TeX 文档及其 `\input{...}` 子文件中的引用键，与 Bib 文件中已有的引用键合并、去重，再从 Zotero 重新获取全部条目并覆盖 Bib 文件。

该命令适合更新文献信息。它会保留仅存在于 Bib 文件中的引用键，因此不用于删除未引用条目。覆盖时使用 Zotero 返回的内容，原 Bib 文件中的手工修改和排版可能被替换；此命令不会自动备份。命令名称中的 sorting 沿用原插件，当前代码没有额外执行本地排序。

### `Zotex: Clean Bib and Check Missing Citations（清理多余条目并检查缺失引用）`

使用当前 TeX 绑定的 Bib，合并当前工作区所有绑定到此 Bib 的 TeX 的引用键，再核对并处理条目：

- **删除多余条目**：移除文档未引用、也不被保留条目依赖的 Bib 条目。删除前，在原文件旁生成带时间戳的 `.bak` 备份。
- **提示缺失条目**：对文档引用了、但 Bib 中不存在的引用键显示警告。只报告缺失，不自动从 Zotero 下载。
- **查看完整结果**：在输出面板的 `Zotex: Bib 检查` 中查看参与扫描的已绑定 TeX、去重后扫描文档数量、删除列表、缺失列表和备份路径。

请从已保存的 TeX 文件运行。扫描范围包含共享此 Bib 的全部已绑定 TeX，及其通过 `\input{...}`、`\include{...}` 引入的子文件。公共子文件只扫描一次；已打开的 TeX 文档使用编辑器中的最新内容，其他文档从磁盘读取。每个文件按自身的 `zotex.latexCitationCommand` 配置识别自定义命令，注释和常见逐字环境中的引用会被忽略。从正文或附件运行，都会合并同一组已绑定文档；没有多余条目时不重写 Bib 或创建备份。

清理时保留剩余条目的原始格式，以及 `@string`、`@preamble`、`@comment`；保留通过 `crossref`、`xref`、`xdata`、`related`、`entryset` 依赖的条目。支持常用引用命令和设置指定的自定义命令，`\nocite{*}` 会保留所有条目。

Bib 必须使用 UTF-8 编码，且没有未保存的编辑。任何已绑定 TeX 或子文件读取失败、出现无法识别的引用命令、部分不支持的导入语法或解析错误时，都会停止整次清理，保留原 Bib。已删除文档的旧绑定可通过绑定列表解除。

此功能不完整解析 TeX 宏和条件编译，也无法发现未绑定且未被引入的其他文档所用的引用。如果文献库还被未登记的 TeX、Markdown 或其他项目使用，应先核实使用范围再清理。

## 设置介绍

在 VS Code 设置中搜索 `zotex`，或在 `settings.json` 中填写以下设置：

| 设置名称 | 默认值 | 说明 |
| --- | --- | --- |
| `zotex.latexCitationCommand` | `"cite"` | 新插入 LaTeX 引用使用的命令名称；支持按工作区文件夹配置。 |
| `zotex.serverUrl` | `"http://localhost:23119"` | Zotero 服务的基础地址，插件会自动追加 `/better-bibtex`。 |
| `zotex.bibliograpyStyle` | `"http://www.zotero.org/styles/apa"` | Markdown 文献脚注使用的参考文献样式地址。名称中的 `bibliograpy` 拼写沿用代码。 |
| `zotex.defaultBibName` | `"ref.bib"` | 首次绑定时的默认文件名；更换已有绑定需使用绑定命令。 |
| `zotex.minimizeAfterPicking` | `false` | 选取文献后是否最小化 Zotero 窗口。 |
| `zotex.bibliographyPackage` | `"biblatex"` | 获取 Bib 条目时使用的格式，可填写 `"biblatex"` 或 `"bibtex"`。 |

例如，在已有的 `settings.json` 对象中加入：

```json
{
  "zotex.latexCitationCommand": "citep",
  "zotex.serverUrl": "http://localhost:23119",
  "zotex.bibliograpyStyle": "http://www.zotero.org/styles/apa",
  "zotex.defaultBibName": "ref.bib",
  "zotex.minimizeAfterPicking": false,
  "zotex.bibliographyPackage": "biblatex"
}
```

LaTeX 引用命令填写 `citep`、`citet`、`textcite`、`autocite`、`citep*` 等名称，不包含 `{}` 或引用键。可省略开头的反斜杠；如果需要填写，在 JSON 中写为 `"\\citep"`。修改后从下一次插入开始生效，例如 `\citep{key1, key2}`，Markdown 引用格式不受此设置影响。

普通插入和导出会识别原有内置命令及当前配置的自定义命令。更换配置后，之前其他自定义命令不保证仍被识别。LaTeX 文档需加载提供所选命令的宏包或自行定义宏。

参考文献样式可在 [Zotero 样式库](https://www.zotero.org/styles) 中查找。VS Code 与 Zotero 分别运行在 WSL 和 Windows 时，需确保插件所在环境能够访问 `zotex.serverUrl` 指定的服务地址。

## 快捷键说明

以下为插件实际声明的默认快捷键，在 LaTeX 或 Markdown 编辑器获得焦点时生效：

| 快捷键 | 对应命令 | 功能 |
| --- | --- | --- |
| `Ctrl+Z` | `Zotex: Add Citation` | 打开 Zotero 引用选择器，仅插入引用。 |
| `Ctrl+Alt+Z` | `Zotex: Cite and Create Bibliography for LaTeX/Pandoc` | 选择文献，插入引用并追加 Bib 条目。 |
| `Ctrl+S` | `Zotex: Add Zotero Selected Citation` | 直接引用 Zotero 当前所选文献，仅插入引用。 |
| `Ctrl+Alt+S` | `Zotex: Add Zotero Selected Citation and Bibliography` | 直接引用 Zotero 当前所选文献并追加 Bib 条目。 |

`Ctrl+Z` 和 `Ctrl+S` 与编辑器常用的撤销、保存快捷键冲突。可在 VS Code 的“键盘快捷方式”中搜索 `Zotex`，为相关命令重新分配按键或移除绑定。

其余命令没有默认快捷键，可从命令面板运行，也可自行绑定。

## 编译与打包

准备 Node.js、Yarn Classic 1.22.22 和 VS Code 扩展打包工具 `vsce`（npm 包名为 `@vscode/vsce`），在项目根目录执行以下命令。编译和打包不需要运行 Zotero，也不需要安装 LaTeX 发行版。

```bash
# 按锁文件安装项目依赖（首次构建或依赖发生变化时执行）
yarn install --frozen-lockfile

# 编译，输出 dist/extension.js
yarn run compile

# 检查代码风格
yarn run lint

# 运行 Bib 清理功能测试
yarn run test:bib-cleanup

# 运行文献库绑定与共享清理测试
yarn run test:bib-bindings

# 生成可安装的 VSIX 文件，过程中自动执行生产构建
vsce package --no-dependencies
```

安装包生成在项目根目录，文件名为 `zotex-<版本号>.vsix`，当前版本对应 `zotex-1.0.0.vsix`。

`yarn run package` 仅生成生产版 JavaScript，不生成 VSIX。项目已通过 Webpack 将运行依赖打入构建产物，打包时使用 `--no-dependencies` 跳过依赖扫描；该方式也可避开当前环境中 `vsce` 解析 `yarn list --json` 失败的问题。

安装时，在 VS Code 扩展面板中选择“从 VSIX 安装…”，选择生成的安装包，安装完成后重新加载窗口。开发期间可运行 `yarn run watch` 持续编译，再按 `F5` 启动扩展调试窗口。

## 版本说明

### 1.0.0

本修改版首次发布，基于原 Zotex 项目的功能进行调整。

- 保留文献选择与引用插入、Bib 导入与刷新、Markdown 文献脚注、剪贴板链接脚注和在 Zotero 中定位文献等功能。
- 新增 `zotex.latexCitationCommand`，支持自定义 LaTeX 引用命令，并用于引用追加和引用键提取。
- 新增 Bib 清理与检查命令：删除多余条目、提示缺失引用键，删除前自动备份，并保留依赖条目。
- 更新插件图标，重写中文使用说明。
- TeX 首次操作 Bib 时提示绑定，按文件记住文献库，切换文档自动使用对应路径。
- 新增绑定列表和解除绑定命令，支持修改绑定及清理失效记录。
- 检测多个 TeX 共享 Bib 并提示；Clean Bib 合并所有已绑定文档的引用，对公共子文件去重后统一清理。
- 已绑定文档无法完整扫描时停止清理，避免遗漏引用后误删条目。
