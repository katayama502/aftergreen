'use strict';
const fs=require('node:fs');
const read=file=>fs.readFileSync(file,'utf8');
const html=read('page.html').replace('/*ENGINE*/',()=>['audit.cjs','samples.cjs','ui.js'].map(read).join('\n'));
if (process.argv.includes('--check')) {
  if (html!==read('index.html')) throw Error('Run node build.cjs and commit index.html');
} else fs.writeFileSync('index.html',html);
