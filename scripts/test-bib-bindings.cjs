const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const Module = require('node:module');
const ts = require('typescript');
function load(file, mocks = {}) {
  const filename = path.resolve(file);
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = mod.require.bind(mod);
  mod.require = name => Object.hasOwn(mocks, name) ? mocks[name] : original(name);
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  return mod.exports;
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zotex-bindings-'));
let passed = 0;
function pass(name) { console.log('PASS', name); passed++; }
async function run() {
  const uri = file => ({ scheme: 'file', fsPath: path.resolve(file), toString: () => 'file:' + path.resolve(file) });
  const mainPath = path.join(dir, 'main.tex');
  const appPath = path.join(dir, 'appendix.tex');
  const childPath = path.join(dir, 'chapter.tex');
  const mainBib = path.join(dir, 'main.bib');
  const appBib = path.join(dir, 'appendix.bib');
  const mainDoc = { uri: uri(mainPath), languageId: 'latex', isUntitled: false,
    getText: () => '\\cite{mainOnly} \\input{chapter}' };
  const appDoc = { uri: uri(appPath), languageId: 'latex', isUntitled: false,
    getText: () => '\\mycite{appendixOnly, missing} \\input{chapter}' };
  const childDoc = { uri: uri(childPath), languageId: 'latex', isUntitled: false,
    getText: () => '\\cite{childOnly}' };
  for (const doc of [mainDoc, appDoc, childDoc]) { fs.writeFileSync(doc.uri.fsPath, '% disk snapshot'); }
  let active = mainDoc;
  let opened = [mainDoc, appDoc, childDoc];
  const warnings = [];
  const output = [];
  const inputRequests = [];
  const answers = [];
  let selectBinding;
  let nextAction;
  const state = new Map();
  const context = { subscriptions: [], workspaceState: {
    get: (key, fallback) => state.has(key) ? state.get(key) : fallback,
    update: async (key, value) => { state.set(key, value); },
  }};
  const vscode = {
    Uri: { file: uri },
    workspace: {
      get textDocuments() { return opened; },
      getConfiguration: (_section, resource) => ({ get: (key, fallback) =>
        key === 'latexCitationCommand' && resource?.fsPath === appPath ? 'mycite' : fallback }),
    },
    window: {
      get activeTextEditor() { return { document: active }; },
      showInputBox: async options => {
        inputRequests.push(options);
        const answer = answers.shift();
        return typeof answer === 'function' ? answer() : answer;
      },
      showWarningMessage: async message => { warnings.push(message); },
      showInformationMessage: async () => { const action = nextAction; nextAction = undefined; return action; },
      showQuickPick: async items => items.find(item => item.binding.texPath === selectBinding),
      createOutputChannel: () => ({ appendLine: line => output.push(line), show: () => {}, dispose: () => {} }),
    },
  };
  const config = load('src/config.ts', { vscode });
  state.set('latestBibName', path.join(dir, 'legacy.bib'));
  answers.push('main.bib');
  assert.equal(await config.getLatestBibName(context, mainDoc), mainBib);
  assert(inputRequests[0].title.includes(mainPath));
  assert.equal(inputRequests[0].value, path.join(dir, 'legacy.bib'));
  assert.equal(state.get('latestBibName'), path.join(dir, 'legacy.bib'));
  pass('first TeX prompts for explicit binding; legacy path is a suggestion only');
  active = appDoc;
  answers.push('appendix.bib');
  assert.equal(await config.getLatestBibName(context, appDoc), appBib);
  active = mainDoc;
  assert.equal(await config.getLatestBibName(context), mainBib);
  assert.equal(inputRequests.length, 2);
  pass('switching documents uses independent saved paths without prompting again');
  const restarted = load('src/config.ts', { vscode });
  assert.equal(await restarted.getLatestBibName(context, appDoc), appBib);
  pass('bindings survive module restart through workspace state');
  answers.push(undefined);
  assert.equal(await config.setWorkspaceBibPath(context, mainDoc), '');
  assert.equal(await config.getLatestBibName(context, mainDoc), mainBib);
  pass('cancel rebind stops operation and retains old binding');
  const newDoc = { ...mainDoc, uri: uri(path.join(dir, 'new.tex')) };
  answers.push('   ');
  assert.equal(await config.getLatestBibName(context, newDoc), '');
  assert.equal(config.getTexBibBindings(context).length, 2);
  pass('empty first selection creates no binding and does not reuse legacy path');
  answers.push('bad.txt');
  await assert.rejects(() => config.setWorkspaceBibPath(context, newDoc), /\.bib/);
  assert.equal(config.getTexBibBindings(context).length, 2);
  pass('invalid path does not change bindings');
  answers.push('main.bib');
  await config.setWorkspaceBibPath(context, appDoc);
  assert(warnings.at(-1).includes(mainPath));
  assert(warnings.at(-1).includes('统一清理一次'));
  assert.deepEqual(config.getTexFilesForBib(context, mainBib), [mainPath, appPath]);
  pass('binding a shared Bib warns and records both TeX consumers');
  const alias = path.join(dir, 'alias.bib');
  fs.writeFileSync(mainBib, '@article{placeholder,title={x}}');
  fs.symlinkSync(mainBib, alias);
  answers.push(alias);
  await config.setWorkspaceBibPath(context, appDoc);
  assert.equal(config.getTexFilesForBib(context, mainBib).length, 2);
  assert.equal(config.canonicalFilePath(alias), config.canonicalFilePath(mainBib));
  pass('symlink aliases count as the same bibliography');
  answers.push('main.bib');
  await config.setWorkspaceBibPath(context, appDoc);
  const core = load('src/bib-cleanup.ts');
  let childReads = 0;
  const clean = load('src/clean-bib.ts', {
    vscode, './config': config, './bib-cleanup': core,
    fs: { ...fs, readFileSync: (file, ...args) => {
      if (file === childPath) { childReads++; }
      return fs.readFileSync(file, ...args);
    } },
  });
  const entries = ['mainOnly', 'appendixOnly', 'childOnly', 'unused'];
  const bib = entries.map(key => '@article{' + key + ',title={' + key + '}}').join('\n');
  fs.writeFileSync(mainBib, bib);
  active = mainDoc;
  // Keep the appendix unsaved in memory; scan the common child from disk.
  opened = [mainDoc, appDoc];
  fs.writeFileSync(childPath, childDoc.getText());
  await clean.cleanBib(context);
  assert.equal(fs.readFileSync(mainBib, 'utf8'), bib.replace('@article{unused,title={unused}}', ''));
  assert(warnings.at(-1).includes('missing'));
  assert(output.some(line => line.includes(mainPath) && line.includes(appPath)));
  assert.equal(childReads, 1);
  assert(output.includes('去重后扫描文档数：3'));
  assert.equal(fs.readdirSync(dir).filter(file => file.endsWith('.bak')).length, 1);
  pass('Clean merges bound TeX, respects each custom command and unsaved content, scans shared child once');
  active = appDoc;
  await clean.cleanBib(context);
  assert(fs.readFileSync(mainBib, 'utf8').includes('mainOnly'));
  assert.equal(fs.readdirSync(dir).filter(file => file.endsWith('.bak')).length, 1);
  pass('Clean from the other TeX retains peer citations and creates no redundant backup');
  fs.unlinkSync(appPath);
  opened = [mainDoc];
  active = mainDoc;
  const before = fs.readFileSync(mainBib);
  await clean.cleanBib(context);
  assert.deepEqual(fs.readFileSync(mainBib), before);
  assert(warnings.at(-1).includes(appPath));
  assert(warnings.at(-1).includes('停止清理'));
  pass('missing closed bound TeX aborts cleanup without changing Bib');
  selectBinding = appPath;
  nextAction = '解除此绑定';
  await config.showTexBibBindings(context);
  assert.deepEqual(config.getTexFilesForBib(context, mainBib), [mainPath]);
  pass('binding list can remove a stale binding for a missing TeX');
  await config.unbindCurrentTexBib(context);
  assert.equal(config.getTexBibBindings(context).length, 0);
  pass('unbind current TeX removes only its association');
  let picks = 0;
  let inserted = 0;
  const requests = [];
  const add = load('src/add-cite-bib.ts', {
    vscode, './config': config,
    './api': { pickCiteKeys: async () => { picks++; return ['newKey']; }, getBibliography: async keys => {
      requests.push(keys); return '\n@article{newKey,title={new}}';
    } },
    './utils': { insertCiteKeys: () => { inserted++; }, getBibliographyKeyFromFile: () => [] },
  });
  answers.push(undefined);
  await add.addCiteBib(context);
  assert.equal(picks, 0);
  assert.equal(inserted, 0);
  assert.equal(requests.length, 0);
  pass('cancel initial binding prevents picker, insertion and Bib writes');
  const targetBib = path.join(dir, 'new.bib');
  // activeTextEditor is queried twice around picker; return a stable editor document.
  answers.push('new.bib');
  await add.addCiteBib(context);
  assert.equal(inserted, 1);
  assert(fs.readFileSync(targetBib, 'utf8').includes('newKey'));
  assert.deepEqual(fs.readFileSync(mainBib), before);
  pass('insert-and-export writes exclusively to the current TeX binding');
  const switching = load('src/add-cite-bib.ts', {
    vscode, './config': config,
    './api': { pickCiteKeys: async () => { active = appDoc; return ['oops']; } },
    './utils': { insertCiteKeys: () => { throw new Error('Must not insert'); } },
  });
  const targetBefore = fs.readFileSync(targetBib);
  await switching.addCiteBib(context);
  assert.deepEqual(fs.readFileSync(targetBib), targetBefore);
  assert(warnings.at(-1).includes('目标文档已切换'));
  pass('focus switch during citation picker cannot insert into a different document');
  active = mainDoc;
  let expectedResource;
  const exporting = load('src/export-bib.ts', {
    vscode, './config': config,
    './api': { getBibliography: async keys => '\n@article{' + keys[0] + ',title={export}}' },
    './utils': {
      getNestedCitekeys: (keys, content, _dir, resource) => {
        expectedResource = resource; assert.equal(content, mainDoc.getText()); keys.push('exported');
      },
      getBibliographyKeyFromFile: () => [],
    },
  });
  await exporting.exportBib(context);
  assert.equal(expectedResource.fsPath, mainPath);
  assert(fs.readFileSync(targetBib, 'utf8').includes('exported'));
  assert.deepEqual(fs.readFileSync(mainBib), before);
  await exporting.flushBib(context);
  assert.equal(fs.readFileSync(targetBib, 'utf8'), '\n@article{exported,title={export}}');
  assert.deepEqual(fs.readFileSync(mainBib), before);
  pass('Export and Flush use the captured TeX binding and resource configuration');
  const md = { ...mainDoc, languageId: 'markdown', uri: uri(path.join(dir, 'note.md')) };
  active = md;
  assert.equal(await config.getLatestBibName(context), path.join(dir, 'legacy.bib'));
  pass('Markdown retains its previous workspace Bib behavior');
  const isolatedState = new Map();
  const isolated = { ...context, workspaceState: {
    get: (key, fallback) => isolatedState.has(key) ? isolatedState.get(key) : fallback,
    update: async (key, value) => { isolatedState.set(key, value); },
  }};
  answers.push('independent.bib');
  assert.equal(await config.getLatestBibName(isolated, mainDoc), path.join(dir, 'independent.bib'));
  assert.equal(await config.getLatestBibName(context, mainDoc), targetBib);
  pass('workspace bindings remain isolated from other workspaces');
  active = mainDoc;
  answers.push(() => { active = appDoc; return 'captured.bib'; });
  assert.equal(await config.setWorkspaceBibPath(context, mainDoc), path.join(dir, 'captured.bib'));
  assert.equal(config.getTexBibBindings(context).find(binding => binding.texPath === mainPath).bibPath,
    path.join(dir, 'captured.bib'));
  pass('focus change in binding input still binds the original TeX');
}
run().then(() => console.log('Passed', passed, 'binding and integration checks.')).catch(error => {
  console.error(error); process.exitCode = 1;
}).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
