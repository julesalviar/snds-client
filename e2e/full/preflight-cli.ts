import { allPassed, formatResults, runPreflight } from './preflight.ts';

// Standalone check: npm run e2e:preflight
runPreflight().then((results) => {
  console.log(formatResults(results));
  const ok = allPassed(results);
  console.log(ok ? '\nPreflight passed.' : '\nPreflight FAILED.');
  process.exit(ok ? 0 : 1);
});
