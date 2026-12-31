import { dirname, resolve } from 'node:path';
import type { ZotexConfig } from './config';
import { bibliographyCommands, splitList } from './latex';

export function detectBibliography(
  source: string, texFile: string, config: Pick<ZotexConfig, 'defaultBibName' | 'bibliographyPackage'>,
) {
  const { defaultBibName, bibliographyPackage } = config;
  let file: string | undefined;
  let biblatex = false;
  let bibtex = false;
  for (const [, command, argument] of bibliographyCommands(source)) {
    const names = splitList(argument);
    if (command === 'usepackage' || command === 'RequirePackage') {
      biblatex ||= names.includes('biblatex');
      bibtex ||= names.includes('natbib');
      continue;
    }

    biblatex ||= command === 'addbibresource';
    bibtex ||= command === 'bibliography';
    for (const name of command === 'bibliography' ? names : [argument.trim()]) {
      if (!name || /[\\{}#~]|:\/\//.test(name)) {
        throw new Error('无法解析文献库路径，请使用本地 .bib 文件的明确路径。');
      }
      const target = resolve(dirname(texFile), /\.bib$/i.test(name) ? name : name + '.bib');
      if (file && file !== target) {
        throw new Error('Zotex 仅支持单个文献库。当前文档声明了多个 Bib 文件，已取消插入。');
      }
      file = target;
    }
  }

  file ??= resolve(dirname(texFile), defaultBibName.trim() || 'ref.bib');
  const detected = bibtex || !biblatex ? 'bibtex' : 'biblatex';
  const format = bibliographyPackage === 'bibtex' || bibliographyPackage === 'biblatex' ? bibliographyPackage : detected;
  return { file, format };
}
