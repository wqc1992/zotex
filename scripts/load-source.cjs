const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Reuse compilation across tests, but isolate module state and VS Code mocks.
const compiled = new Map();
module.exports = function createLoader(modules = {}) {
  function load(name) {
    if (modules[name]) return modules[name];
    if (!name.startsWith('./')) return require(name);
    if (!compiled.has(name)) {
      const source = fs.readFileSync(path.join(__dirname, '../src', name + '.ts'), 'utf8');
      const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      });
      compiled.set(name, new Function('require', 'exports', outputText));
    }
    const exports = modules[name] = {};
    compiled.get(name)(load, exports);
    return exports;
  }
  return load;
};
