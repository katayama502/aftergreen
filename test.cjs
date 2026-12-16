'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const {audit,markdown}=require('./audit.cjs');
const samples=require('./samples.cjs')();
const lines=(...rows)=>rows.map(x=>JSON.stringify(x)).join('\n');
const call=(id,command)=>({type:'assistant',message:{content:[{type:'tool_use',id,name:command?'Bash':'Edit',input:{command}}]}});
const finish=(id,content='ok',is_error=false)=>({type:'user',message:{content:[{type:'tool_result',tool_use_id:id,content,is_error}]}});
const run=(cmd,out='10 passed',error=false)=>audit(lines(call('x',cmd),finish('x',out,error)));
const codex=(cmd,output)=>audit(lines(
  {type:'response_item',payload:{type:'function_call',call_id:'k',name:'exec_command',arguments:JSON.stringify({cmd})}},
  {type:'response_item',payload:{type:'function_call_output',call_id:'k',output}}));
for (const [expected,sample] of Object.entries(samples)) test('demo '+expected,()=>assert.equal(audit(sample).status,expected));
test('physical lines and edit count',()=>{
 const r=audit('\n'+samples.stale);
 assert.deepEqual([r.lastTest,r.lastEdit,r.laterEdits,r.tests],[10,14,2,2]);
});
test('negative exit wins over pass text',()=>assert.equal(codex('pytest','Process exited with code 1\n10 passed').status,'failed'));
test('no explicit Codex exit',()=>assert.equal(codex('pytest','10 passed').status,'unknown'));
test('structured exit',()=>assert.equal(codex('pytest',JSON.stringify({metadata:{exit_code:0},output:'10 passed'})).status,'current'));
test('nonzero is_error',()=>assert.equal(run('npm test','15 passed',true).status,'failed'));
test('failure beats an earlier pass',()=>assert.equal(audit(samples.stale+'\n'+lines(call('z','npm test'),finish('z','3 failed'))).status,'failed'));
test('piped failure',()=>assert.equal(run('npm test | tail -1','13 passed, 2 failed').status,'failed'));
test('compound exit',()=>assert.equal(run('pytest || true').status,'compound'));
test('zero tests',()=>assert.equal(run('pytest','0 passed').status,'unknown'));
test('skipped tests',()=>assert.equal(run('pytest -q','2 passed, 1 skipped').status,'limited'));
test('filtered suite',()=>assert.equal(run('pytest -k smoke').status,'limited'));
test('read-only after pass',()=>assert.equal(audit(lines(call('t','npm test'),finish('t','5 passed'),call('s','git status'),finish('s'))).status,'current'));
test('unknown script after pass',()=>assert.equal(audit(lines(call('t','npm test'),finish('t','5 passed'),call('s','python script.py'),finish('s'))).status,'unknown'));
test('shell write after pass',()=>assert.equal(audit(lines(call('t','npm test'),finish('t','5 passed'),call('s','sed -i s/x/y/ f'),finish('s'))).status,'stale'));
test('a test started while editing',()=>assert.equal(audit(lines(call('e'),call('t','pytest'),finish('e'),finish('t','2 passed'))).status,'stale'));
test('parallel test ambiguity',()=>assert.equal(audit(lines(call('a','pytest'),call('b','npm test'),finish('a','1 failed'),finish('b','22 passed'))).status,'unknown'));
test('unmatched test call',()=>assert.equal(audit(lines(call('a','pytest'))).status,'unknown'));
test('partial JSON',()=>assert.equal(audit(samples.current+'\n{').status,'unknown'));
test('prose alone proves nothing',()=>assert.equal(audit(lines({type:'assistant',message:{content:[{type:'text',text:'pytest 100 passed'}]}})).status,'none'));
test('mixed sessions',()=>assert.equal(audit(samples.current+'\n'+samples.stale).status,'unknown'));
test('only fixed labels in exports',()=>{
 const r=run('npm test -- secret-value','10 passed\nsecret-value');
 assert.ok(!JSON.stringify(r).includes('secret-value')&&!markdown(r).includes('secret-value'));
});
test('codex exec JSON',()=>{
 const r=audit(lines({type:'item.completed',item:{id:'one',type:'command_execution',command:"/bin/zsh -lc 'pytest -q'",exit_code:0,aggregated_output:'5 passed',status:'completed'}}));
 assert.equal(r.status,'current');
});
test('node test summary',()=>assert.equal(run('node --test','# pass 4\n# fail 0').status,'current'));
test('node test failure',()=>assert.equal(run('node --test','# pass 4\n# fail 1').status,'failed'));
test('latest command started and still running',()=>assert.equal(run('npm test','Process running with session ID 12\n15 passed').status,'unknown'));
test('project fixtures',()=>{
 for(const key of ['stale','current']) assert.equal(fs.readFileSync(key+'.jsonl','utf8').trim(),samples[key]);
});
test('CLI check and stdin',()=>{
 const cli=(...args)=>spawnSync(process.execPath,['cli.cjs',...args],{input:samples.current,encoding:'utf8'});
 assert.equal(cli('--check','stale.jsonl').status,1);
 assert.equal(cli('--check','current.jsonl').status,0);
 assert.equal(cli('--check','missing.jsonl').status,2);
 assert.equal(JSON.parse(cli('--json','-').stdout).status,'current');
 assert.match(cli('--md','-').stdout,/Start line/);
});
test('generated page is current',()=>assert.equal(spawnSync(process.execPath,['build.cjs','--check']).status,0));
