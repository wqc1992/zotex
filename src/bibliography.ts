import { appendFile, readFile } from 'node:fs/promises';
import { TextEditor, window, workspace } from 'vscode';
import { toJSON } from '@orcid/bibtex-parse-js';
import type { ZotexConfig } from './config';
import { getBibliography } from './api';
import { detectBibliography } from './tex-bibliography';

function citationKeys(content: string): string[] {
  try {
    const entries: { citationKey?: string }[] = toJSON(content);
    return entries.flatMap(entry => entry.citationKey ? [entry.citationKey] : []);
  } catch {
    throw new Error('无法解析 Bib 条目，请检查文献库和 Zotero 导出格式。');
  }
}

async function readBib(file: string) {
  let content: string | undefined;
  try {
    content = await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new Error('无法读取文献库，请检查路径和权限。文件为 ' + file);
    }
  }
  if (workspace.textDocuments.some(doc => doc.isDirty && doc.uri.fsPath === file)) {
    throw new Error('请先保存 Bib 文件中的修改。');
  }
  return content;
}

// Serialize read, export and append for each shared file within this extension host.
const pending = new Map<string, Promise<boolean>>();

async function queueUpdate(file: string, update: (queued: boolean) => Promise<boolean>) {
  const previous = pending.get(file);
  // A failed write must not prevent the next request from running.
  const ready = previous?.catch(() => {}) ?? Promise.resolve();
  const task = ready.then(() => update(!!previous));
  pending.set(file, task);
  try {
    return await task;
  } finally {
    if (pending.get(file) === task) {
      pending.delete(file);
    }
  }
}

function validateExportedEntries(entries: string, missing: string[], existing: Set<string>) {
  const exported = new Set<string>();
  for (const key of citationKeys(entries)) {
    if (existing.has(key)) {
      throw new Error(`Zotero 导出的引用键与文献库冲突（${key}），已取消写入。`);
    }
    if (exported.has(key)) {
      throw new Error(`Zotero 导出结果含有重复引用键（${key}），已取消写入。`);
    }
    exported.add(key);
  }
  if (missing.some(key => !exported.has(key))) {
    throw new Error('Zotero 返回的 Bib 条目不完整，请检查引用键。');
  }
}

async function appendMissingEntries(
  target: ReturnType<typeof detectBibliography>, original: string | undefined,
  keys: string[], serverUrl: string, checkEditor: () => void,
) {
  const { file, format } = target;
  const existing = new Set(citationKeys(original ?? ''));
  const missing = keys.filter(key => !existing.has(key));
  if (!missing.length) {
    return false;
  }

  const entries = await getBibliography(serverUrl, missing, format);
  validateExportedEntries(entries, missing, existing);
  if (await readBib(file) !== original) {
    throw new Error('Bib 文件在导出期间已发生变化，请重试。');
  }
  checkEditor();
  const separator = original && !original.endsWith('\n') ? '\n' : '';
  try {
    await appendFile(file, separator + entries + '\n', { flag: original === undefined ? 'ax' : 'a' });
    return true;
  } catch {
    throw new Error('无法写入文献库，请检查目录、写入权限或文件是否刚被创建。文件为 ' + file);
  }
}

export async function ensureBibliography(editor: TextEditor, keys: string[], config: ZotexConfig) {
  const { document } = editor;
  const texFile = document.uri.fsPath;
  let source = document.getText();
  let version = document.version;
  const target = detectBibliography(source, texFile, config);
  const { file } = target;
  if (!/\.bib$/i.test(file) || file === texFile) {
    throw new Error('请将 zotex.defaultBibName 设置为 .bib 文件路径。');
  }

  const checkEditor = () => {
    if (window.activeTextEditor !== editor || document.languageId !== 'latex' || document.version !== version) {
      throw new Error('当前文档已切换或修改，请重新插入引用。');
    }
  };
  const appended = await queueUpdate(file, async queued => {
    const original = await readBib(file);
    if (queued && document.version !== version) {
      source = document.getText();
      version = document.version;
      const current = detectBibliography(source, texFile, config);
      if (current.file !== file || current.format !== target.format) {
        throw new Error('文献库路径或导出格式已更改，请重新插入引用。');
      }
    }
    checkEditor();
    return appendMissingEntries(target, original, keys, config.serverUrl, checkEditor);
  });
  return { source, version, writtenFile: appended ? file : undefined };
}
