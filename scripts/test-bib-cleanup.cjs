// Run with: node scripts/test-bib-cleanup.cjs (uses the existing TypeScript dependency).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
function load(file, mocks = {}) {
  const filename = path.resolve(file);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = mod.require.bind(mod);
  mod.require = name => Object.hasOwn(mocks, name) ? mocks[name] : originalRequire(name);
  mod._compile(compiled, filename);
  return mod.exports;
}
const core = load('src/bib-cleanup.ts');
const { cleanBibliography, collectCleanupCitations } = core;
let checks = 0;
function check(name, fn) { fn(); checks++; console.log('PASS', name); }
const keep = '@article{keep, title = {Nested {title}}, author = "A, B"}';
const extra = '@book{extra, title = {Unused}}';
const bib = '% Header\r\n@string{journal = "Journal"}\r\n' + keep + '\r\n'
  + '@comment{Keep this metadata}\r\n' + extra + '\r\n@preamble{"prefix"}\r\n';
check('remove only unused records; preserve retained bytes, comments and directives', () => {
  const result = cleanBibliography(bib, ['keep', 'missing', 'keep']);
  assert.equal(result.content, bib.replace(extra, ''));
  assert.deepEqual(result.removed, ['extra']);
  assert.deepEqual(result.missing, ['missing']);
});
check('no changes when everything is used', () => assert.equal(cleanBibliography(bib, ['keep', 'extra']).content, bib));
check('nocite wildcard retains all records but still reports explicitly missing keys', () => {
  const result = cleanBibliography(bib, ['*', 'missing']);
  assert.equal(result.content, bib);
  assert.deepEqual(result.missing, ['missing']);
});
check('no citations removes all ordinary entries', () => {
  assert.deepEqual(cleanBibliography(bib, []).removed, ['keep', 'extra']);
});
check('keep recursive dependencies, including cycles; report missing parents', () => {
  const source = '@inproceedings{child,crossref={parent},xdata={data, absent}}\n'
    + '@proceedings{parent,xref={grand}}\n@book{grand,crossref={child}}\n@xdata{data,title={Shared}}\n' + extra;
  const result = cleanBibliography(source, ['child']);
  assert.deepEqual(result.removed, ['extra']);
  assert.deepEqual(result.missing, ['absent']);
});
check('parenthesized entries, quotes, escapes and @ inside values', () => {
  const source = '@article(keep, title="Quoted ) @mail \\" test", note={Nested {value}})\n' + extra;
  assert.equal(cleanBibliography(source, ['keep']).content, source.replace(extra, ''));
});
check('malformed input aborts', () => {
  for (const source of ['@article{bad,title={unfinished}', '@article{,title={x}}']) {
    assert.throws(() => cleanBibliography(source, []));
  }
});
check('dependency string macros abort rather than delete referenced data', () => {
  assert.throws(() => cleanBibliography('@article{child,crossref=parentMacro}', ['child']));
});
const root = path.resolve('/tmp/zotex-cleanup-test/main.tex');
const scan = (content, custom = 'mycite', read = () => { throw new Error('Missing input'); }) =>
  collectCleanupCitations(root, content, custom, read);
check('standard/custom/starred commands, optional arguments and punctuated keys', () => {
  assert.deepEqual(scan('\\citep*[see {a[b]}][p. 2]{a-b, c:d} \\mycite{custom} \\textcite{a-b}'), ['a-b', 'c:d', 'custom']);
});
check('ignore comments and common verbatim environments; preserve escaped percent', () => {
  const source = '% \\cite{ignored}\n\\cite{keep} % \\cite{ignored2}\n'
    + '\\% \\cite{escaped}\n\\begin{verbatim}\\cite{verbatim}\\end{verbatim}\n'
    + '\\verb|\\cite{inline}|\n\\begin{comment}\\cite{comment}\\end{comment}';
  assert.deepEqual(scan(source), ['keep', 'escaped']);
});
check('input/include scan multiple files on a line and stop cycles', () => {
  const children = {
    [path.resolve(path.dirname(root), 'a.tex')]: '\\cite{a} \\input{main}',
    [path.resolve(path.dirname(root), 'b.tex')]: '\\cite{b}',
  };
  assert.deepEqual(scan('\\cite{root} \\input{a} \\include{b.tex}', 'cite', file => children[file]), ['root', 'a', 'b']);
});
check('missing subfile and unsupported syntax abort', () => {
  for (const source of ['\\input{missing}', '\\includeonly{a}', '\\subfile{a}', '\\cites{a}{b}',
    '\\cite{unfinished', '\\cite{\\macro}', '\\cite{#1}', '\\input unbraced']) {
    assert.throws(() => scan(source), source);
  }
});
check('nocite wildcard is collected', () => assert.deepEqual(scan('\\nocite{*}'), ['*']));

async function commandChecks() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zotex-cleanup-'));
  try {
    const bibPath = path.join(dir, 'ref.bib');
    const mainPath = path.join(dir, 'main.tex');
    let content = '\\cite{keep, missing}';
    let dirty = false;
    const uri = file => ({ scheme: 'file', fsPath: file, toString: () => 'file:' + file });
    const warnings = [];
    const output = [];
    const vscode = {
      Uri: { file: uri },
      workspace: { get textDocuments() { return dirty ? [{ uri: uri(bibPath), isDirty: true }] : []; } },
      window: {
        activeTextEditor: { document: { languageId: 'latex', isUntitled: false, uri: uri(mainPath), getText: () => content } },
        showWarningMessage: async message => warnings.push(message),
        showInformationMessage: async () => {},
        createOutputChannel: () => ({ appendLine: line => output.push(line), show: () => {}, dispose: () => {} }),
      },
    };
    const { cleanBib } = load('src/clean-bib.ts', {
      vscode,
      './config': {
        getLatestBibName: async () => bibPath,
        latexCitationCommand: () => 'cite',
        canonicalFilePath: file => path.resolve(file),
        getTexFilesForBib: () => [mainPath],
      },
      './bib-cleanup': core,
    });
    const context = { subscriptions: [] };
    fs.writeFileSync(bibPath, bib);
    await cleanBib(context);
    assert.equal(fs.readFileSync(bibPath, 'utf8'), bib.replace(extra, ''));
    const backups = fs.readdirSync(dir).filter(file => file.endsWith('.bak'));
    assert.equal(backups.length, 1);
    assert.equal(fs.readFileSync(path.join(dir, backups[0]), 'utf8'), bib);
    assert(warnings.some(message => message.includes('missing')));
    assert(output.some(message => message.includes('extra')));
    checks++; console.log('PASS command backs up original, removes extra, reports missing');
    fs.writeFileSync(bibPath, bib);
    dirty = true;
    await cleanBib(context);
    assert.equal(fs.readFileSync(bibPath, 'utf8'), bib);
    assert(warnings.at(-1).includes('未保存'));
    checks++; console.log('PASS command refuses dirty Bib');
    dirty = false;
    content = '\\input{absent}';
    await cleanBib(context);
    assert.equal(fs.readFileSync(bibPath, 'utf8'), bib);
    assert.equal(fs.readdirSync(dir).filter(file => file.endsWith('.bak')).length, 1);
    checks++; console.log('PASS scan failure leaves original untouched');
    content = '\\cite{keep}';
    fs.writeFileSync(bibPath, '@article{broken,title={unfinished}');
    await cleanBib(context);
    assert.equal(fs.readFileSync(bibPath, 'utf8'), '@article{broken,title={unfinished}');
    assert.equal(fs.readdirSync(dir).filter(file => file.endsWith('.bak')).length, 1);
    checks++; console.log('PASS malformed Bib leaves original untouched');
    fs.writeFileSync(bibPath, Buffer.from([0xff, 0xfe]));
    await cleanBib(context);
    assert.deepEqual(fs.readFileSync(bibPath), Buffer.from([0xff, 0xfe]));
    assert(warnings.at(-1).includes('UTF-8'));
    checks++; console.log('PASS unsupported encoding leaves bytes untouched');
    fs.unlinkSync(bibPath);
    await cleanBib(context);
    assert.equal(fs.existsSync(bibPath), false);
    assert(warnings.at(-1).includes('keep'));
    checks++; console.log('PASS missing Bib reports keys without creating a file');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
commandChecks().then(() => console.log('Passed', checks, 'checks.')).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
