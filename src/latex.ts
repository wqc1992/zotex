// Consume escaped characters and literal examples before looking for declarations.
function texSource(source: string) {
  return source.replace(
    /\\begin\{(verbatim\*?|Verbatim|lstlisting|minted|comment)\}[\s\S]*?\\end\{\1\}|\\verb\*?([^\sA-Za-z])[^\r\n]*?\2|\\\\|\\%|%[^\r\n]*(?:\r?\n[ \t]*)?/g,
    token => {
      if (token === '\\%') {
        return '%';
      }
      return token.startsWith('%') ? '' : ' ';
    },
  );
}

export function bibliographyCommands(source: string) {
  const commands = /\\(usepackage|RequirePackage|bibliography|addbibresource)\s*(?:\[[^\]]*\]\s*)?\{([^}]*)\}/g;
  return texSource(source).matchAll(commands);
}

// Citation offsets must refer to the unmodified editor text.
export function citationCommands(source: string, command: string) {
  const commands = ['cite', 'citet', 'citep', 'citet*', 'citep*', 'citeauthor', 'citeyear', command]
    .map(name => name.replace('*', '\\*'));
  const pattern = new RegExp('\\\\(?:' + commands.join('|') + ')(?:\\[[^\\]]*\\])*\\{([^{}]*)\\}', 'g');
  return source.matchAll(pattern);
}

export function splitList(value: string) {
  return value.split(',').map(item => item.trim());
}
