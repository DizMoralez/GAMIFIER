// Terminal runner, no Node needed. From the v1 folder (TZ= is optional):
// TZ=America/New_York /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m tests/run-jsc.js
import { runTests } from './tests.js';

const results = runTests();
for (const r of results) print(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : `\n      ${r.error}`}`);
const failed = results.filter(r => !r.ok).length;
print(`\n${results.length - failed}/${results.length} passed`);
