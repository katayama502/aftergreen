#!/usr/bin/env node
'use strict';
const {readFileSync} = require('node:fs');
const {audit,markdown,advice} = require('./audit.cjs');
const args=process.argv.slice(2);
const paths=args.filter(x=>!x.startsWith('--'));
const usage='Usage: node cli.cjs [--json | --md] [--check] <session.jsonl | ->';
if (args.includes('--help')) { console.log(usage); process.exit(0); }
if (paths.length!==1 || args.some(x=>x.startsWith('--')&&!['--json','--md','--check'].includes(x))
    || (args.includes('--md')&&args.includes('--json'))) {
  console.error(usage); process.exit(2);
}
try {
  const r=audit(readFileSync(paths[0]==='-' ? 0 : paths[0],'utf8'));
  if (args.includes('--json')) console.log(JSON.stringify(r,null,2));
  else if (args.includes('--md')) process.stdout.write(markdown(r));
  else console.log([
    'Aftergreen · '+r.status.toUpperCase()+' · '+r.source,
    r.tests+' test runs | '+r.edits+' edit signals | last test L'+(r.lastTest??'-')+' | last edit L'+(r.lastEdit??'-'),
    r.malformed+' malformed rows | '+r.gaps+' opaque tools | '+r.unmatched+' unpaired calls'+(r.mixed?' | mixed sessions':''),
    advice[r.status]
  ].join('\n'));
  if (args.includes('--check') && r.status!=='current') process.exitCode=1;
} catch { console.error('Could not read the session. Check the file path or stdin.'); process.exitCode=2; }
