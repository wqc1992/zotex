import { Range, window } from 'vscode';
import { pickCiteKeys } from './api';
import { ensureBibliography } from './bibliography';
import { readConfig } from './config';
import { citationEdit } from './citation';

export async function addCitation(selected: boolean) {
  const editor = window.activeTextEditor;
  if (editor?.document.languageId !== 'latex') {
    return;
  }

  let writtenFile: string | undefined;
  try {
    const { document } = editor;
    if (document.isUntitled || document.uri.scheme !== 'file') {
      throw new Error('请先将 LaTeX 文档保存为本地文件。');
    }
    const config = readConfig(document.uri);
    const keys = [...new Set(await pickCiteKeys(selected, config))];
    if (!keys.length || window.activeTextEditor !== editor || document.languageId !== 'latex') {
      return;
    }

    // Already cited keys may still need to be added to the Bib file.
    const result = await ensureBibliography(editor, keys, config);
    writtenFile = result.writtenFile;
    if (window.activeTextEditor !== editor || document.languageId !== 'latex' || document.version !== result.version) {
      throw new Error('当前文档已切换或修改，正文引用未插入，请重试。');
    }
    const { active, isEmpty } = editor.selection;
    const change = citationEdit(
      isEmpty ? result.source : '', document.offsetAt(active), config.latexCitationCommand, keys,
    );
    if (!change) {
      return;
    }
    const range = new Range(document.positionAt(change.start), document.positionAt(change.end));
    let edited: boolean;
    try {
      edited = await editor.edit(edit => edit.replace(range, change.text));
    } catch {
      edited = false;
    }
    if (!edited) {
      throw new Error('正文引用插入失败，请检查文档是否可编辑后重试。');
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : '插入引用失败，请重试。';
    void window.showWarningMessage(writtenFile ? `文献条目已写入 ${writtenFile}。${message}` : message);
  }
}
