const assert = require('node:assert/strict');
const test = require('node:test');
const path = require('node:path');
const load = require('./load-source.cjs')();
const { citationEdit } = load('./citation');
const { detectBibliography } = load('./tex-bibliography');

function insert(marked, keys, command = 'cite') {
  const source = marked.replace('|', '');
  const edit = citationEdit(source, marked.indexOf('|'), command, keys);
  return edit ? source.slice(0, edit.start) + edit.text + source.slice(edit.end) : source;
}

test('append to long custom and built-in citations, preserving optional arguments', () => {
  for (const name of ['custom*', 'citep']) {
    const prefix = '\\' + name + '[see][p. 2]{' + 'a'.repeat(80);
    const marked = prefix.slice(0, 4) + '|' + prefix.slice(4) + '}';
    assert.equal(insert(marked, ['smith:2024', 'lee.2025'], 'custom*'), prefix + ', smith:2024, lee.2025}');
  }
});

test('ignore comments and literal examples, respect package hints and explicit formats', () => {
  const cases = [
    ['\\usepackage[backend=biber]{xcolor,biblatex}\n\\bibliography{papers}', 'auto', 'bibtex'],
    ['\\usepackage{natbib}\n\\addbibresource{papers.bib}', 'auto', 'bibtex'],
    ['\\usepackage[backend=biber]{biblatex}', 'auto', 'biblatex'],
    ['\\addbibresource[location=local]{papers.bib}', 'auto', 'biblatex'],
    ['\\addbibresource{papers.bib}', 'bibtex', 'bibtex'],
    ['\\bibliography{papers}', 'biblatex', 'biblatex'],
    ['\\usepackage{natbib}', 'auto', 'bibtex'],
    ['\\bibliography % comment\n {papers}', 'auto', 'bibtex'],
  ];
  for (const [declaration, setting, expected] of cases) {
    const source = ('10\\% % \\addbibresource{ignored.bib}\n\\verb|\\bibliography{bad}|\n'
      + '\\begin{verbatim}\n\\usepackage{biblatex}\\bibliography{bad}\n\\end{verbatim}\n'
      + declaration + '\n');
    const texFile = path.resolve('main.tex');
    assert.deepEqual(detectBibliography(source, texFile, {
      defaultBibName: 'papers.bib', bibliographyPackage: setting,
    }), { file: path.resolve('papers.bib'), format: expected }, declaration);
  }
});

test('append inside, on both boundaries or across spaces, preserving surrounding text', () => {
  for (const [marked, expected] of [
    ['|\\cite{A}', '\\cite{A, B}'],
    ['\\cite{A}|', '\\cite{A, B}'],
    ['x|   \\cite{A}', 'x   \\cite{A, B}'],
    ['\\cite{A}   |x', '\\cite{A, B}   x'],
    ['\\ci|te{A}', '\\cite{A, B}'],
    ['\\cite{|}', '\\cite{B}'],
    ['\\cite{A, |}', '\\cite{A, B}'],
    ['\\cite{A,|}', '\\cite{A, B}'],
    ['\\citep*[see][p. 3]{A} |', '\\citep*[see][p. 3]{A, B} '],
    ['\\cite{A} | \\cite{C}', '\\cite{A, C, B}'],
    ['\\cite{A}   | \\cite{C}', '\\cite{A, C, B}'],
    ['\\cite{A}. |', '\\cite{A}. \\cite{B}'],
    ['|字\\cite{A}', '\\cite{B}字\\cite{A}'],
    ['\\cite{A}\n|', '\\cite{A}\n\\cite{B}'],
    ['|\t\\cite{A}', '\\cite{B}\t\\cite{A}'],
  ]) {
    assert.equal(insert(marked, ['B']), expected, marked);
  }
});

test('merge adjacent citations before, between, inside and after, keeping first occurrence order', () => {
  for (const marked of [
    '|\\cite{A, B}  \\cite{B, C}',
    '  |  \\cite{A, B}  \\cite{B, C}',
    '\\cite{A, B} | \\cite{B, C}',
    '\\cite{A, B}|\\cite{B, C}',
    '\\cite{A, B}\\cite{B, C}|',
    '\\cite{A, B}  \\cite{B, C}   |',
    '\\ci|te{A, B}  \\cite{B, C}',
    '\\cite{A, B}  \\cite{B, |C}',
  ]) {
    const source = marked.replace('|', '');
    const expected = 'X' + source.replace(/\\cite.*\}/, '\\cite{A, B, C, D}') + 'Y';
    assert.equal(insert('X' + marked + 'Y', ['C', 'D', 'A']), expected, marked);
  }
});

test('merge entire compatible groups even if all selected keys are present', () => {
  const marked = '\\citep*[p. 2]{A} \\citep*[p. 2]{B}  \\citep*[p. 2]{A, C}|';
  assert.equal(insert(marked, ['A', 'B']), '\\citep*[p. 2]{A, B, C}');
});

test('differences in citation style, notes or non-space separators preserve separate commands', () => {
  for (const prefix of ['\\citep{A} ', '\\cite[p. 1]{A} ', '\\cite{A}, ', '\\cite{A}\n', '\\cite{A}\t']) {
    assert.equal(insert(prefix + '\\cite{B}|', ['C']), prefix + '\\cite{B, C}');
  }
});

test('select the nearer incompatible group, preferring the left on ties', () => {
  assert.equal(insert('\\cite{A} | \\citep{B}', ['C']), '\\cite{A, C}  \\citep{B}');
  assert.equal(insert('\\cite{A}   | \\citep{B}', ['C']), '\\cite{A}    \\citep{B, C}');
});

test('resolve the fallback relative to the TeX file and keep absolute declarations', () => {
  const file = path.resolve('paper', 'supp', 'appendix.tex');
  const config = { defaultBibName: '../ref.bib', bibliographyPackage: 'auto' };
  assert.deepEqual(detectBibliography('', file, config), {
    file: path.resolve('paper', 'ref.bib'), format: 'bibtex',
  });
  const absolute = path.resolve('books.bib').split(path.sep).join('/');
  assert.deepEqual(detectBibliography('\\addbibresource{' + absolute + '}', file, config), {
    file: path.resolve('books.bib'), format: 'biblatex',
  });
});
