const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const createLoader = require('./load-source.cjs');
const http = require('node:http');
const { once } = require('node:events');
const { contributes } = require('../package.json');

async function setup(source = '', cursor = source.length, languageId = 'latex') {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'zotex-test-'));
  test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const exportsRequested = [];
  const commands = {};
  const settings = {};
  const requests = [];
  const warnings = [];
  const editor = {
    document: {
      uri: { scheme: 'file', fsPath: path.join(dir, 'main.tex') },
      version: 1, languageId, getText: () => source,
      positionAt: n => n, offsetAt: n => n,
    },
    selection: { active: cursor, isEmpty: true },
    edit(callback) {
      callback({ replace({ start, end }, text) {
        editor.document.version++;
        source = source.slice(0, start) + text + source.slice(end);
      } });
      return true;
    },
  };
  const modules = {
    vscode: {
      Range: class Range {
        constructor(start, end) { this.start = start; this.end = end; }
      },
      window: { activeTextEditor: editor, showWarningMessage: message => warnings.push(message) },
      workspace: { textDocuments: [], getConfiguration: () => ({ get: (key, fallback) => settings[key] ?? fallback }) },
      commands: { registerCommand(id, action) { commands[id] = action; } },
    },
  };
  const replies = { picker: '[@smith:2024; @lee.2025]' };
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (request.method === 'GET' && url.pathname === '/better-bibtex/cayw') {
      requests.push(url);
      replies.onPick?.();
      response.writeHead(replies.status ?? 200).end(replies.picker);
      return;
    }
    if (request.method !== 'POST' || url.pathname !== '/better-bibtex/json-rpc'
        || request.headers['content-type'] !== 'application/json') {
      response.writeHead(400).end();
      return;
    }
    let body = '';
    request.setEncoding('utf8');
    for await (const chunk of request) body += chunk;
    const json = JSON.parse(body);
    exportsRequested.push(json);
    if (replies.onExport) await replies.onExport();
    if (replies.stall) return;
    const result = json.params[0].map(key => '@article{' + key + ', title={Test}}').join('\n');
    response.end(replies.export ?? JSON.stringify({ result }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  test.after(() => server.close());
  settings.serverUrl = 'http://127.0.0.1:' + server.address().port;

  const load = createLoader(modules);
  load('./extension').activate({ subscriptions: [] });
  return { replies, server, workspace: modules.vscode.workspace, commands, settings, requests, warnings, dir, exportsRequested, editor, text: () => source };
}

const picker = 'zotex.addCitation';
const selected = 'zotex.addZoteroSelectedCitation';

test('only the two LaTeX commands are exposed and registered', async () => {
  const { commands, requests, text } = await setup('', 0, 'markdown');
  assert.deepEqual(Object.keys(commands), [picker, selected]);
  for (const entries of [contributes.commands, contributes.menus.commandPalette, contributes.keybindings]) {
    assert.deepEqual(entries.map(item => item.command), [picker, selected]);
  }
  for (const action of Object.values(commands)) await action();
  assert.deepEqual(requests, []);
  assert.equal(text(), '');
});

test('picker inserts multiple keys at the cursor', async () => {
  const { commands, requests, text } = await setup('AB', 1);
  await commands[picker]();
  assert.equal(requests[0].searchParams.has('selected'), false);
  assert.equal(text(), 'A\\cite{smith:2024, lee.2025}B');
});

test('selected items use the configured starred command', async () => {
  const { commands, requests, text, settings } = await setup();
  settings.latexCitationCommand = '\\custom*';
  await commands[selected]();
  assert.equal(requests[0].searchParams.get('selected'), 'true');
  assert.equal(text(), '\\custom*{smith:2024, lee.2025}');
});

test('invalid command leaves the document unchanged', async () => {
  const { commands, settings, warnings, text } = await setup('ABC');
  settings.latexCitationCommand = 'cite{}';
  await commands[picker]();
  assert.equal(warnings.length, 1);
  assert.equal(text(), 'ABC');
});

test('default to BibTeX without hints and create ref.bib once for both commands', async () => {
  const { commands, dir, exportsRequested } = await setup();
  const file = path.join(dir, 'ref.bib');
  await commands[picker]();
  const original = fs.readFileSync(file, 'utf8');
  assert.match(original, /@article\{smith:2024,/);
  assert.match(original, /@article\{lee\.2025,/);
  await commands[selected]();
  assert.equal(exportsRequested.length, 1);
  assert.equal(exportsRequested[0].method, 'item.export');
  assert.deepEqual(exportsRequested[0].params, [['smith:2024', 'lee.2025'], 'bibtex']);
  assert.equal(fs.readFileSync(file, 'utf8'), original);
});

test('custom BibTeX file preserves existing entries and appends only missing keys', async () => {
  const { commands, dir, settings, exportsRequested } = await setup();
  settings.defaultBibName = 'papers.bib';
  settings.bibliographyPackage = 'bibtex';
  const file = path.join(dir, 'papers.bib');
  const old = '@book{smith:2024, title={Manual}}';
  fs.writeFileSync(file, old);
  await commands[selected]();
  assert.deepEqual(exportsRequested[0].params, [['lee.2025'], 'bibtex']);
  assert.equal(fs.readFileSync(file, 'utf8'), old + '\n@article{lee.2025, title={Test}}\n');
  assert.equal(fs.existsSync(path.join(dir, 'ref.bib')), false);
});

test('untitled document and failed Bib write leave the citation out', async () => {
  const { commands, editor, settings, warnings, requests, text } = await setup('ABC');
  editor.document.isUntitled = true;
  await commands[picker]();
  assert.equal(requests.length, 0);
  editor.document.isUntitled = false;
  settings.defaultBibName = 'missing-folder/ref.bib';
  await commands[picker]();
  assert.equal(warnings.length, 2);
  assert.equal(text(), 'ABC');
});

test('auto is the default and a supplement shares its parent bibliography', async () => {
  const format = contributes.configuration[0].properties['zotex.bibliographyPackage'];
  assert.equal(format.default, 'auto');
  assert.deepEqual(format.enum, ['auto', 'bibtex', 'biblatex']);
  const main = await setup('\\bibliography{papers}\n');
  main.settings.defaultBibName = 'unused.bib';
  await main.commands[picker]();
  assert.equal(main.exportsRequested[0].params[1], 'bibtex');
  const file = path.join(main.dir, 'papers.bib');
  const original = fs.readFileSync(file, 'utf8');
  const supp = await setup('\\bibliography{../papers.bib}\n');
  fs.mkdirSync(path.join(main.dir, 'supp'));
  supp.editor.document.uri.fsPath = path.join(main.dir, 'supp', 'supp.tex');
  await supp.commands[selected]();
  assert.match(supp.text(), /\\cite\{/);
  assert.equal(supp.exportsRequested.length, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), original);
  assert.deepEqual(fs.readdirSync(path.join(main.dir, 'supp')), []);
});

test('multiple bibliographies leave the document and Bib files unchanged', async () => {
  for (const source of ['\\bibliography{one, two, ./one.bib}\n',
    '\\addbibresource{one.bib}\n\\addbibresource{two.bib}\n']) {
    const doc = await setup(source);
    await doc.commands[selected]();
    assert.match(doc.warnings[0], /仅支持单个文献库/);
    assert.equal(doc.text(), source);
    assert.deepEqual(fs.readdirSync(doc.dir), []);
    assert.deepEqual(doc.exportsRequested, []);
  }
});

test('equivalent paths still identify one bibliography', async () => {
  const doc = await setup('\\bibliography{papers}\n\\bibliography{./papers.bib}\n');
  await doc.commands[picker]();
  assert.deepEqual(doc.warnings, []);
  assert.deepEqual(fs.readdirSync(doc.dir), ['papers.bib']);
});

test('unresolved macros do not create a spurious file', async () => {
  const source = '\\addbibresource{\\jobname.bib}\n';
  const doc = await setup(source);
  await doc.commands[picker]();
  assert.equal(doc.warnings.length, 1);
  assert.equal(doc.text(), source);
  assert.deepEqual(fs.readdirSync(doc.dir), []);
});

test('native HTTP preserves picker options and UTF-8 keys and titles', async () => {
  const doc = await setup();
  doc.settings.minimizeAfterPicking = true;
  doc.replies.picker = '[@王2026]';
  doc.replies.export = JSON.stringify({ result: '@book{王2026, title={文献测试}}' });
  await doc.commands[selected]();
  assert.deepEqual(doc.warnings, []);
  assert.deepEqual(Object.fromEntries(doc.requests[0].searchParams), {
    format: 'pandoc', brackets: '1', minimize: 'true', selected: 'true',
  });
  assert.deepEqual(doc.exportsRequested[0], {
    jsonrpc: '2.0', id: 1, method: 'item.export', params: [['王2026'], 'bibtex'],
  });
  assert.equal(doc.text(), '\\cite{王2026}');
  assert.equal(fs.readFileSync(path.join(doc.dir, 'ref.bib'), 'utf8'), '@book{王2026, title={文献测试}}\n');
});

test('HTTP and export errors leave both files unchanged', async () => {
  for (const [reply, message] of [
    [{ status: 503 }, /HTTP 503/],
    [{ export: '<html>' }, /JSON/],
    [{ export: JSON.stringify({ error: { message: 'Export failed' } }) }, /Export failed/],
  ]) {
    const doc = await setup('ABC');
    Object.assign(doc.replies, reply);
    await doc.commands[picker]();
    assert.match(doc.warnings[0], message);
    assert.equal(doc.text(), 'ABC');
    assert.deepEqual(fs.readdirSync(doc.dir), []);
  }
});

test('deduplicate keys within one citation while filling missing bibliography entries', async () => {
  const doc = await setup('\\cite{A} and \\cite{A, A}');
  doc.replies.picker = '[@A; @B; @B]';
  await doc.commands[selected]();
  assert.equal(doc.text(), '\\cite{A} and \\cite{A, B}');
  assert.deepEqual(doc.exportsRequested[0].params[0], ['A', 'B']);
  const existing = await setup('\\cite{A}');
  existing.replies.picker = '[@A]';
  existing.editor.edit = () => assert.fail('should skip redundant edits');
  await existing.commands[picker]();
  assert.deepEqual(existing.warnings, []);
  assert.equal(existing.text(), '\\cite{A}');
  assert.match(fs.readFileSync(path.join(existing.dir, 'ref.bib'), 'utf8'), /@article\{A,/);
});

test('picker cancellation has no side effects or warning', async () => {
  const doc = await setup('ABC');
  for (const empty of ['', '[]', '   ']) {
    doc.replies.picker = empty;
    await doc.commands[picker]();
  }
  assert.deepEqual(doc.warnings, []);
  assert.deepEqual(doc.exportsRequested, []);
  assert.deepEqual(fs.readdirSync(doc.dir), []);
  assert.equal(doc.text(), 'ABC');
});

test('unreachable Zotero shows a Chinese connection hint', async () => {
  const doc = await setup();
  await new Promise(resolve => doc.server.close(resolve));
  await doc.commands[picker]();
  assert.match(doc.warnings[0], /无法连接 Zotero/);
  assert.equal(doc.text(), '');
});

test('only the export has a 30 second deadline', { timeout: 35000 }, async t => {
  const doc = await setup('ABC');
  const timeout = AbortSignal.timeout.bind(AbortSignal);
  const deadlines = [];
  t.mock.method(AbortSignal, 'timeout', ms => {
    deadlines.push(ms);
    return timeout(50);
  });
  doc.replies.stall = true;
  await doc.commands[picker]();
  assert.deepEqual(deadlines, [30000]);
  assert.equal(doc.requests.length, 1);
  assert.match(doc.warnings[0], /导出.*超时/);
  assert.equal(doc.text(), 'ABC');
  assert.deepEqual(fs.readdirSync(doc.dir), []);
});

test('dirty or externally modified Bib files stay unchanged', async () => {
  const doc = await setup('ABC');
  const file = path.join(doc.dir, 'ref.bib');
  doc.workspace.textDocuments.push({ isDirty: true, uri: { fsPath: file } });
  await doc.commands[picker]();
  assert.match(doc.warnings[0], /先保存/);
  assert.deepEqual(doc.exportsRequested, []);
  doc.workspace.textDocuments.length = 0;
  const external = '@book{other, title={Manual}}';
  doc.replies.onExport = () => fs.writeFileSync(file, external);
  await doc.commands[picker]();
  assert.match(doc.warnings[1], /发生变化/);
  assert.equal(fs.readFileSync(file, 'utf8'), external);
  assert.equal(doc.text(), 'ABC');
});

test('concurrent requests serialize Bib writes and do not duplicate citation keys', async () => {
  const doc = await setup();
  doc.replies.picker = '[@A]';
  doc.replies.onExport = () => new Promise(resolve => setTimeout(resolve, 30));
  await Promise.all([doc.commands[picker](), doc.commands[selected]()]);
  assert.deepEqual(doc.warnings, []);
  assert.equal(doc.exportsRequested.length, 1);
  assert.equal(fs.readFileSync(path.join(doc.dir, 'ref.bib'), 'utf8'), '@article{A, title={Test}}\n');
  assert.equal(doc.text(), '\\cite{A}');
});

test('changing TeX during export cancels both writes', async () => {
  const doc = await setup('ABC');
  doc.replies.onExport = () => { doc.editor.document.version = 2; };
  await doc.commands[picker]();
  assert.match(doc.warnings[0], /文档已切换或修改/);
  assert.equal(doc.text(), 'ABC');
  assert.deepEqual(fs.readdirSync(doc.dir), []);
});

test('reuse one config and document snapshot per command, then refresh on the next command', async () => {
  const doc = await setup('\\cite{A} \\cite{B}');
  const { document } = doc.editor;
  const getText = document.getText;
  const getConfiguration = doc.workspace.getConfiguration;
  let configReads = 0;
  let textReads = 0;
  document.getText = () => { textReads++; return getText(); };
  doc.workspace.getConfiguration = (section, uri) => {
    assert.equal(section, 'zotex');
    assert.equal(uri, document.uri);
    configReads++;
    return getConfiguration();
  };
  const url = doc.settings.serverUrl;
  doc.replies.picker = '[@B; @C; @C]';
  doc.replies.onPick = () => {
    doc.settings.serverUrl = 'invalid';
    doc.settings.defaultBibName = 'next.bib';
    doc.settings.bibliographyPackage = 'biblatex';
  };
  await doc.commands[picker]();
  assert.deepEqual(doc.warnings, []);
  assert.equal(configReads, 1);
  assert.equal(textReads, 1);
  assert.equal(doc.text(), '\\cite{A, B, C}');
  assert.deepEqual(doc.exportsRequested[0].params, [['B', 'C'], 'bibtex']);
  assert.deepEqual(fs.readdirSync(doc.dir), ['ref.bib']);

  doc.settings.serverUrl = url;
  doc.replies.onPick = undefined;
  await doc.commands[selected]();
  assert.deepEqual(doc.warnings, []);
  assert.equal(configReads, 2);
  assert.equal(textReads, 2);
  assert.equal(doc.exportsRequested[1].params[1], 'biblatex');
  assert.equal(fs.existsSync(path.join(doc.dir, 'next.bib')), true);
});

test('normalize server URL for both picker and export', async () => {
  const doc = await setup();
  doc.settings.serverUrl = '  ' + doc.settings.serverUrl + '///  ';
  await doc.commands[picker]();
  assert.deepEqual(doc.warnings, []);
  assert.equal(doc.requests[0].pathname, '/better-bibtex/cayw');
  assert.equal(doc.exportsRequested.length, 1);
  assert.equal(doc.text(), '\\cite{smith:2024, lee.2025}');
});

test('reject duplicate, conflicting and missing export keys without modifying either file', async () => {
  const doc = await setup('ABC');
  const file = path.join(doc.dir, 'ref.bib');
  const original = '@book{A, title={Manual}}';
  const entry = '@book{B, title={Beta}}';
  fs.writeFileSync(file, original);
  doc.replies.picker = '[@A; @B]';
  for (const [result, message] of [
    [entry + '\n' + entry, /重复引用键（B）/],
    [entry + '\n' + original, /冲突（A）/],
    ['@book{C, title={Other}}', /不完整/],
  ]) {
    doc.replies.export = JSON.stringify({ result });
    await doc.commands[picker]();
    assert.match(doc.warnings.pop(), message);
    assert.equal(doc.text(), 'ABC');
    assert.equal(fs.readFileSync(file, 'utf8'), original);
  }
  doc.replies.export = JSON.stringify({ result: '@comment{one}\n@comment{two}\n' + entry });
  await doc.commands[picker]();
  assert.deepEqual(doc.warnings, []);
  assert.equal(doc.text(), 'ABC\\cite{A, B}');
});

test('failed edits report a new Bib write only once and retries preserve entries', async () => {
  const doc = await setup('ABC');
  doc.settings.defaultBibName = 'papers.bib';
  const edit = doc.editor.edit;
  doc.editor.edit = async () => { throw new Error('read only'); };
  await doc.commands[picker]();
  assert.match(doc.warnings[0], /已写入 .*papers\.bib。正文引用插入失败/);
  const file = path.join(doc.dir, 'papers.bib');
  const saved = fs.readFileSync(file, 'utf8');
  doc.editor.edit = () => false;
  await doc.commands[selected]();
  assert.match(doc.warnings[1], /^正文引用插入失败/);
  assert.equal(doc.text(), 'ABC');
  doc.editor.edit = edit;
  await doc.commands[picker]();
  assert.equal(doc.text(), 'ABC\\cite{smith:2024, lee.2025}');
  assert.equal(doc.exportsRequested.length, 1);
  assert.equal(fs.readFileSync(file, 'utf8'), saved);
});

test('queued operations reuse an unchanged document without a second full read', async () => {
  const doc = await setup('\\cite{A}');
  const document = doc.editor.document;
  const getText = document.getText;
  let reads = 0;
  document.getText = () => { reads++; return getText(); };
  doc.replies.picker = '[@A]';
  doc.replies.onExport = () => new Promise(resolve => setTimeout(resolve, 30));
  await Promise.all([doc.commands[picker](), doc.commands[selected]()]);
  assert.deepEqual(doc.warnings, []);
  assert.equal(reads, 2);
  assert.equal(doc.exportsRequested.length, 1);
  assert.equal(doc.text(), '\\cite{A}');
});
