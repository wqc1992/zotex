import { toJSON } from '@orcid/bibtex-parse-js';
import * as path from 'path';

interface BibEntry {
  start: number;
  end: number;
  key: string;
  dependencies: string[];
}

// Find complete records without rewriting the formatting of retained records.
function bibEntries(content: string): BibEntry[] {
  const entries: BibEntry[] = [];
  const header = /@([a-zA-Z]+)\s*([{(])/g;
  let match: RegExpExecArray | null;
  while ((match = header.exec(content)) !== null) {
    const lineStart = content.lastIndexOf('\n', match.index) + 1;
    if (content.slice(lineStart, match.index).trimStart().startsWith('%')) {
      continue;
    }
    const type = match[1].toLowerCase();
    const open = match[2];
    const close = open === '{' ? '}' : ')';
    const bodyStart = header.lastIndex;
    let braces = 0;
    let quoted = false;
    let end = bodyStart;
    for (; end < content.length; end++) {
      const char = content[end];
      if (char === '\\') {
        end++;
        continue;
      }
      if (char === '"' && braces === 0 && type !== 'comment') {
        quoted = !quoted;
      }
      if (!quoted) {
        if (char === close && braces === 0) {
          break;
        }
        if (char === '{') {
          braces++;
        } else if (char === '}') {
          braces--;
        }
      }
    }
    if (end >= content.length || braces !== 0 || quoted) {
      throw new Error('Bib 文件存在未闭合的条目，已停止清理。');
    }
    header.lastIndex = end + 1;
    if (['comment', 'preamble', 'string'].includes(type)) {
      continue;
    }
    // The existing parser accepts braced records; normalize only for validation.
    const body = content.slice(bodyStart, end);
    if (/(?:^|,)\s*(?:crossref|xref|xdata|related|entryset)\s*=\s*[^\s{"]/i.test(body)) {
      throw new Error('Bib 依赖字段包含无法安全解析的字符串宏，已停止清理。');
    }
    const keyMatch = /^\s*([^\s,{}()]+)\s*,/.exec(body);
    if (!keyMatch) {
      throw new Error('Bib 文件存在无法识别的引用键，已停止清理。');
    }
    const parsed = toJSON('@' + type + '{' + body + '}');
    if (parsed.length !== 1 || parsed[0].citationKey !== keyMatch[1]) {
      throw new Error('Bib 条目解析失败，已停止清理。');
    }
    const dependencies: string[] = [];
    for (const [field, value] of Object.entries(parsed[0].entryTags || {})) {
      if (['crossref', 'xref', 'xdata', 'related', 'entryset'].includes(field.toLowerCase())) {
        dependencies.push(...String(value).split(',').map(key => key.trim()).filter(Boolean));
      }
    }
    entries.push({ start: match.index, end: end + 1, key: keyMatch[1], dependencies });
  }
  return entries;
}

export function cleanBibliography(content: string, citationKeys: string[]) {
  const entries = bibEntries(content);
  const byKey = new Map<string, BibEntry[]>();
  for (const entry of entries) {
    byKey.set(entry.key, [...(byKey.get(entry.key) || []), entry]);
  }
  const required = new Set(citationKeys);
  if (required.delete('*')) {
    entries.forEach(entry => required.add(entry.key));
  }
  // Keep parent / shared data records needed by cited records, transitively.
  for (const key of required) {
    for (const entry of byKey.get(key) || []) {
      entry.dependencies.forEach(dependency => required.add(dependency));
    }
  }
  const missing = [...required].filter(key => !byKey.has(key));
  const removed = [...new Set(entries.filter(entry => !required.has(entry.key)).map(entry => entry.key))];
  let cleaned = '';
  let offset = 0;
  for (const entry of entries) {
    if (!required.has(entry.key)) {
      cleaned += content.slice(offset, entry.start);
      offset = entry.end;
    }
  }
  cleaned += content.slice(offset);
  return { content: cleaned, removed, missing };
}

function stripTexComments(content: string) {
  return content.replace(/\\begin\{(verbatim\*?|Verbatim|lstlisting|minted|comment)\}[\s\S]*?\\end\{\1\}/g, '')
    .replace(/\\verb\*?([^\w\s])[^\n]*?\1/g, '')
    .replace(/(^|[^\\])(?:\\\\)*%[^\n]*/g, match => match.slice(0, match.indexOf('%')));
}

// Balanced groups support optional arguments containing braced text or brackets.
function texGroup(content: string, start: number, open: string, close: string) {
  let depth = 1;
  let braces = 0;
  for (let end = start + 1; end < content.length; end++) {
    const char = content[end];
    if (char === '\\') {
      end++;
      continue;
    }
    if (open === '[') {
      if (char === '{') { braces++; }
      if (char === '}') { braces--; }
    }
    if (braces === 0) {
      if (char === open) { depth++; }
      if (char === close) { depth--; }
      if (depth === 0) {
        return { value: content.slice(start + 1, end), end: end + 1 };
      }
    }
  }
  throw new Error('TeX 命令参数未闭合，已停止清理。');
}

export function collectCleanupCitations(
  rootPath: string,
  rootContent: string,
  customCommand: string,
  readText: (file: string) => string,
  options: {
    visited?: Set<string>;
    citationCommandForFile?: (file: string) => string;
    fileIdentity?: (file: string) => string;
  } = {},
) {
  const keys = new Set<string>();
  const visited = options.visited || new Set<string>();
  const identity = options.fileIdentity || path.resolve;
  function visit(file: string, raw: string) {
    const absolute = path.resolve(file);
    const id = identity(absolute);
    if (visited.has(id)) { return; }
    visited.add(id);
    const command = options.citationCommandForFile ? options.citationCommandForFile(absolute) : customCommand;
    const known = new Set(['cite', 'citet', 'citep', 'citeauthor', 'citeyear', 'citeyearpar',
      'textcite', 'parencite', 'autocite', 'footcite', 'footcitetext', 'smartcite', 'supercite',
      'fullcite', 'footfullcite', 'nocite', command.replace(/\*$/, '').toLowerCase()]);
    const content = stripTexComments(raw);
    const commands = /\\([a-zA-Z@]+)\*?/g;
    let match: RegExpExecArray | null;
    while ((match = commands.exec(content)) !== null) {
      const name = match[1].toLowerCase();
      if (['includeonly', 'import', 'subimport', 'subfile', 'inputfrom', 'includefrom'].includes(name)) {
        throw new Error('暂不支持 \\' + match[1] + ' 的文档扫描，已停止清理。');
      }
      const citation = known.has(name);
      const input = ['input', 'include'].includes(name);
      if (!citation && !input) {
        if (name.includes('cite')) {
          throw new Error('无法安全识别引用命令 \\' + match[1] + '，已停止清理。');
        }
        continue;
      }
      let cursor = commands.lastIndex;
      while (/\s/.test(content[cursor] || '') && cursor < content.length) { cursor++; }
      while (citation && content[cursor] === '[') {
        cursor = texGroup(content, cursor, '[', ']').end;
        while (/\s/.test(content[cursor] || '') && cursor < content.length) { cursor++; }
      }
      if (content[cursor] !== '{') {
        throw new Error('无法识别 \\' + match[1] + ' 的参数，已停止清理。');
      }
      const group = texGroup(content, cursor, '{', '}');
      commands.lastIndex = group.end;
      if (/[{}\\#]/.test(group.value)) {
        throw new Error('引用键或子文件路径包含宏或嵌套参数，已停止清理。');
      }
      if (citation) {
        group.value.split(',').map(key => key.trim()).filter(Boolean).forEach(key => keys.add(key));
      } else {
        let child = group.value.trim();
        if (!path.extname(child)) { child += '.tex'; }
        child = path.resolve(path.dirname(absolute), child);
        if (!visited.has(identity(child))) { visit(child, readText(child)); }
      }
    }
  }
  visit(rootPath, rootContent);
  return [...keys];
}
