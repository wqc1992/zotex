import * as vscode from 'vscode';
import * as path from 'path';
import { existsSync, realpathSync, statSync } from 'fs';

export function serverUrl() {
  return vscode.workspace.getConfiguration('zotex').get('serverUrl', 'http://localhost:23119') + '/better-bibtex';
}

export function bibliograpyStyle() {
  return vscode.workspace.getConfiguration('zotex').get('bibliograpyStyle', 'http://www.zotero.org/styles/apa');
}

export function defaultBibName(){
  return vscode.workspace.getConfiguration('zotex').get('defaultBibName', 'ref.bib');
}

export function minimizeAfterPicking() {
  return vscode.workspace.getConfiguration('zotex').get('minimizeAfterPicking', false);
}

export function bibliographyPackage() {
  return vscode.workspace.getConfiguration('zotex').get('bibliographyPackage', false);
}

export function latexCitationCommand(resource = vscode.window.activeTextEditor?.document.uri) {
  const command = vscode.workspace.getConfiguration('zotex', resource)
    .get<string>('latexCitationCommand', 'cite').trim().replace(/^\\/, '');
  if (!/^[a-zA-Z@]+\*?$/.test(command)) {
    throw new Error('Invalid zotex.latexCitationCommand: use a command name such as cite or citep, without braces.');
  }
  return command;
}

export interface TexBibBinding {
  texPath: string;
  bibPath: string;
}

const bindingsKey = 'texBibBindings';

// Resolve aliases before comparing, including a new Bib in a symlinked directory.
export function canonicalFilePath(file: string): string {
  const absolute = path.resolve(file);
  let canonical: string;
  if (existsSync(absolute)) {
    canonical = realpathSync(absolute);
  } else if (existsSync(path.dirname(absolute))) {
    canonical = path.join(realpathSync(path.dirname(absolute)), path.basename(absolute));
  } else {
    canonical = absolute;
  }
  return process.platform === 'win32' ? canonical.toLowerCase() : canonical;
}

export function getTexBibBindings(context: vscode.ExtensionContext): TexBibBinding[] {
  return context.workspaceState.get<TexBibBinding[]>(bindingsKey, []).map(binding => ({ ...binding }));
}

export function getTexFilesForBib(context: vscode.ExtensionContext, bibPath: string): string[] {
  const bib = canonicalFilePath(bibPath);
  return [...new Set(getTexBibBindings(context)
    .filter(binding => canonicalFilePath(binding.bibPath) === bib)
    .map(binding => binding.texPath))];
}

function savedDocument(document = vscode.window.activeTextEditor?.document) {
  if (!document || document.isUntitled || document.uri.scheme !== 'file') {
    throw new Error('请先打开已保存到本地的 TeX 或 Markdown 文件。');
  }
  if (!['latex', 'markdown'].includes(document.languageId)) {
    throw new Error('此命令仅支持 TeX 或 Markdown 文件。');
  }
  return document;
}

function bindingFor(context: vscode.ExtensionContext, document: vscode.TextDocument) {
  const tex = canonicalFilePath(document.uri.fsPath);
  return getTexBibBindings(context).find(binding => canonicalFilePath(binding.texPath) === tex);
}

export async function setWorkspaceBibPath(
  context: vscode.ExtensionContext,
  document = vscode.window.activeTextEditor?.document,
): Promise<string> {
  const target = savedDocument(document);
  const isTex = target.languageId === 'latex';
  const existing = isTex ? bindingFor(context, target)?.bibPath : context.workspaceState.get<string>('latestBibName');
  // Old workspace paths are suggestions only; never silently bind a new TeX to one.
  const suggestion = existing || context.workspaceState.get<string>('latestBibName') || defaultBibName();
  const value = await vscode.window.showInputBox({
    value: suggestion,
    title: isTex ? '绑定 Bib：' + target.uri.fsPath : '设置 Markdown 的 Bib 路径',
    prompt: '输入 .bib 文件路径；相对路径以此文档目录为基准。取消则停止本次操作。',
  });
  if (value === undefined || value.trim() === '') { return ''; }
  const bibPath = path.resolve(path.dirname(target.uri.fsPath), value.trim());
  if (path.extname(bibPath).toLowerCase() !== '.bib' || path.basename(bibPath).length <= 4) {
    throw new Error('请选择 .bib 文件。');
  }
  if (existsSync(bibPath) && !statSync(bibPath).isFile()) {
    throw new Error('Bib 路径必须指向文件，不能是目录。');
  }
  if (canonicalFilePath(bibPath) === canonicalFilePath(target.uri.fsPath)) {
    throw new Error('Bib 文件不能与当前文档是同一个文件。');
  }
  if (!isTex) {
    await context.workspaceState.update('latestBibName', bibPath);
    return bibPath;
  }
  const tex = canonicalFilePath(target.uri.fsPath);
  const bindings = getTexBibBindings(context).filter(binding => canonicalFilePath(binding.texPath) !== tex);
  const shared = bindings.filter(binding => canonicalFilePath(binding.bibPath) === canonicalFilePath(bibPath));
  bindings.push({ texPath: path.resolve(target.uri.fsPath), bibPath });
  await context.workspaceState.update(bindingsKey, bindings);
  if (shared.length > 0) {
    void vscode.window.showWarningMessage('此 Bib 已被以下 TeX 绑定：'
      + shared.map(binding => binding.texPath).join('、')
      + '。分别 Clean 可能重复清理；Clean Bib 将合并所有已绑定 TeX 的引用，并去重后统一清理一次。');
  }
  return bibPath;
}

export async function getLatestBibName(
  context: vscode.ExtensionContext,
  document = vscode.window.activeTextEditor?.document,
): Promise<string> {
  const target = savedDocument(document);
  const existing = target.languageId === 'latex'
    ? bindingFor(context, target)?.bibPath
    : context.workspaceState.get<string>('latestBibName');
  return existing || setWorkspaceBibPath(context, target);
}

async function removeBinding(context: vscode.ExtensionContext, texPath: string) {
  const tex = canonicalFilePath(texPath);
  await context.workspaceState.update(bindingsKey,
    getTexBibBindings(context).filter(binding => canonicalFilePath(binding.texPath) !== tex));
  void vscode.window.showInformationMessage('已解除 Bib 绑定：' + texPath + '。下次修改 Bib 时将重新提示绑定。');
}

export async function unbindCurrentTexBib(context: vscode.ExtensionContext) {
  const target = savedDocument();
  if (target.languageId !== 'latex') { throw new Error('请在 TeX 文件中运行此命令。'); }
  if (!bindingFor(context, target)) {
    void vscode.window.showInformationMessage('当前 TeX 尚未绑定 Bib。');
    return;
  }
  await removeBinding(context, target.uri.fsPath);
}

export async function showTexBibBindings(context: vscode.ExtensionContext) {
  const bindings = getTexBibBindings(context);
  if (bindings.length === 0) {
    void vscode.window.showInformationMessage('当前工作区没有 TeX–Bib 绑定。首次修改 Bib 时会提示绑定。');
    return;
  }
  const selected = await vscode.window.showQuickPick(bindings.map(binding => ({
    label: binding.texPath,
    description: binding.bibPath,
    detail: '此 Bib 共绑定 ' + getTexFilesForBib(context, binding.bibPath).length + ' 个 TeX；选择后可查看或解除绑定。',
    binding,
  })), { title: 'TeX–Bib 绑定（当前工作区）', matchOnDescription: true });
  if (!selected) { return; }
  const action = await vscode.window.showInformationMessage(
    'TeX：' + selected.binding.texPath + ' → Bib：' + selected.binding.bibPath, '解除此绑定');
  if (action === '解除此绑定') {
    await removeBinding(context, selected.binding.texPath);
  }
}
