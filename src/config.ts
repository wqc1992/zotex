import { Uri, workspace } from 'vscode';

export interface ZotexConfig {
  serverUrl: string;
  minimizeAfterPicking: boolean;
  latexCitationCommand: string;
  defaultBibName: string;
  bibliographyPackage: 'auto' | 'bibtex' | 'biblatex';
}

export function readConfig(resource: Uri): ZotexConfig {
  const settings = workspace.getConfiguration('zotex', resource);
  const command = settings.get<string>('latexCitationCommand', 'cite').trim().replace(/^\\/, '');
  if (!/^[a-zA-Z@]+\*?$/.test(command)) {
    throw new Error('请将 zotex.latexCitationCommand 设为 cite、citep 等命令名，不要包含花括号。');
  }
  return {
    serverUrl: settings.get<string>('serverUrl', 'http://localhost:23119').trim().replace(/\/+$/, ''),
    minimizeAfterPicking: settings.get('minimizeAfterPicking', false),
    latexCitationCommand: command,
    defaultBibName: settings.get('defaultBibName', 'ref.bib'),
    bibliographyPackage: settings.get<ZotexConfig['bibliographyPackage']>('bibliographyPackage', 'auto'),
  };
}
