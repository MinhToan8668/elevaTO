// Nạp JSZip (UMD) đã có sẵn ở ai/vendor để kiểm tra file Word tool xuất ra. ai/ là gói ESM nên không require thẳng được.
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'ai', 'vendor', 'jszip', 'jszip.min.js'), 'utf8');
const m = { exports: {} };
new Function('module', 'exports', src)(m, m.exports);
module.exports = m.exports;
