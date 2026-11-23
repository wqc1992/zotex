import * as vscode from 'vscode';
import { constants, copyFileSync, existsSync, readFileSync, writeFileSync } from 'fs';
import { canonicalFilePath, getLatestBibName, getTexFilesForBib, latexCitationCommand } from './config';
import { cleanBibliography, collectCleanupCitations } from './bib-cleanup';

const cleaning = new Set<string>();

export async function cleanBib(context: vscode.ExtensionContext) {
  let lock: string | undefined;
  try {
    const editor = vscode.window.activeTextEditor;
    if (!editor || editor.document.languageId !== 'latex' || editor.document.isUntitled) {
      throw new Error('请先打开已保存的 TeX 文件，再运行 Bib 清理。');
    }
    // Capture the document before the Bib path input can change editor focus.
    const root = editor.document;
    const bibPath = await getLatestBibName(context, root);
    if (!bibPath) { return; }
    const bibIdentity = canonicalFilePath(bibPath);
    if (cleaning.has(bibIdentity)) {
      throw new Error('此 Bib 正在清理，请等待本次操作结束。');
    }
    cleaning.add(bibIdentity);
    lock = bibIdentity;
    const openBib = vscode.workspace.textDocuments.find(doc => doc.uri.scheme === 'file'
      && canonicalFilePath(doc.uri.fsPath) === bibIdentity);
    if (openBib?.isDirty) {
      throw new Error('Bib 文件有未保存的修改，请先保存后再清理。');
    }
    const readText = (file: string) => {
      const identity = canonicalFilePath(file);
      const doc = vscode.workspace.textDocuments.find(document => document.uri.scheme === 'file'
        && canonicalFilePath(document.uri.fsPath) === identity);
      return doc ? doc.getText() : readFileSync(file, 'utf8');
    };
    const texPaths = getTexFilesForBib(context, bibPath);
    // Include the captured document even if its binding was removed during a prompt.
    if (!texPaths.some(file => canonicalFilePath(file) === canonicalFilePath(root.uri.fsPath))) {
      texPaths.push(root.uri.fsPath);
    }
    const keys = new Set<string>();
    const visited = new Set<string>();
    for (const file of texPaths) {
      try {
        const content = canonicalFilePath(file) === canonicalFilePath(root.uri.fsPath) ? root.getText() : readText(file);
        collectCleanupCitations(file, content, latexCitationCommand(vscode.Uri.file(file)), readText, {
          visited,
          citationCommandForFile: child => latexCitationCommand(vscode.Uri.file(child)),
          fileIdentity: canonicalFilePath,
        }).forEach(key => keys.add(key));
      } catch (error) {
        throw new Error('无法完整扫描已绑定 TeX：' + file + '。已停止清理。' + (error as Error).message);
      }
    }
    const exists = existsSync(bibPath);
    const originalBytes = exists ? readFileSync(bibPath) : Buffer.alloc(0);
    const original = originalBytes.toString('utf8');
    if (!Buffer.from(original, 'utf8').equals(originalBytes)) {
      throw new Error('Bib 文件不是有效的 UTF-8 编码，已停止清理。');
    }
    const result = cleanBibliography(original, [...keys]);
    let backup = '';
    if (result.removed.length > 0) {
      backup = bibPath + '.' + new Date().toISOString().replace(/[:.]/g, '-') + '.bak';
      // Exclusive backups never overwrite a previous copy. Recheck before writing.
      copyFileSync(bibPath, backup, constants.COPYFILE_EXCL);
      if (!readFileSync(bibPath).equals(originalBytes)) {
        throw new Error('Bib 文件在检查期间发生变化，已停止清理。');
      }
      writeFileSync(bibPath, result.content, 'utf8');
    }
    const summary = result.removed.length > 0
      ? '已删除 ' + result.removed.length + ' 个多余 Bib 条目。备份：' + backup
      : '未发现多余 Bib 条目。';
    const report = vscode.window.createOutputChannel('Zotex: Bib 检查');
    context.subscriptions.push(report);
    report.appendLine('TeX：' + root.uri.fsPath);
    report.appendLine('参与合并检查的已绑定 TeX：\n' + texPaths.join('\n'));
    report.appendLine('去重后扫描文档数：' + visited.size);
    report.appendLine('Bib：' + bibPath);
    report.appendLine(summary);
    report.appendLine('已删除：' + (result.removed.join(', ') || '无'));
    report.appendLine('缺失引用键（含依赖条目）：' + (result.missing.join(', ') || '无'));
    if (result.missing.length > 0) {
      report.show(true);
      const preview = result.missing.slice(0, 10).join(', ');
      await vscode.window.showWarningMessage(summary + ' Bib 中缺少 ' + result.missing.length
        + ' 个引用键：' + preview + (result.missing.length > 10 ? ' …（完整列表见输出面板）' : ''));
    } else {
      await vscode.window.showInformationMessage(summary);
    }
  } catch (error) {
    await vscode.window.showWarningMessage('Zotex：' + (error as Error).message);
  } finally {
    if (lock !== undefined) { cleaning.delete(lock); }
  }
}
