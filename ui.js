'use strict';
const $=id=>document.getElementById(id);
let ja=navigator.language.startsWith('ja'), sample='stale', page=0, toastTimer;
const demos=examples();
let r=Aftergreen.audit(demos.stale);
const t=(en,jp)=>ja?jp:en;
const icons={
  passed:'M4 12l5 5L20 6', failed:'M6 6l12 12M18 6 6 18',
  edit:'M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3',
  unknown:'M12 5v9m0 4v1', copy:'M9 9h11v12H9zM15 5V3H4v12h2',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  folder:'M2 6h8l2 3h10l-2 11H3L2 6zM4 6V4h6l2 2h7v3',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
  picture:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M15 8h1',
  clock:'M12 7v6l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0'
};
function icon(name,size=17){
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="'+(icons[name]||icons.unknown)+'"/></svg>';
}
function verdict(){
  return ({
    stale:t('An edit followed a pass.','合格後に再編集の形跡があります'),
    current:t('A passing run is on record.','直近のテストに合格記録があります'),
    failed:t('The last run shows a failure.','直近のテストに失敗の記録があります'),
    limited:t('The test scope may be limited.','一部のテストだけの可能性があります'),
    compound:t('The result may be masked.','終了コードだけでは判断できません'),
    unknown:t('The evidence is incomplete.','判定に必要な情報が不足しています'),
    none:t('No recognized test run.','対応するテスト実行が見つかりません')
  })[r.status];
}
function reason(){
  return ({
    stale:t('The run on line '+r.lastTest+' passed. Edits during or after that run may have changed the code. Test again before merging.',
      r.lastTest+'行目のテスト開始以降に編集の記録が'+r.laterEdits+'件あります。マージ前に再テストしてください。'),
    current:t('No later edit was detected. Confirm the intended tests ran on the right project.','その後の編集は検出されませんでした。対象プロジェクトとテスト範囲は別途確認してください。'),
    failed:t('Check the failure at line '+r.lastTest+' and test the latest code again.',r.lastTest+'行目からの失敗内容を確認し、最新版で再テストしてください。'),
    limited:t('Arguments or skipped cases may limit this run. Check the selection and rerun the intended suite.','引数による絞り込みやスキップを確認し、対象全体でテストしてください。'),
    compound:t('A pipe, chained command or script can hide the test exit status. Run the test directly.','パイプや複合コマンドではテストの終了状態が隠れる場合があります。単独で再実行してください。'),
    unknown:t('Review the log for missing results, overlapping commands or unsupported tools. Run one suite directly.','結果の欠落、実行の重複、未対応のツールを確認し、テストを単独で実行してください。'),
    none:t('Check the file format or run a supported test command and import the log again.','ログ形式を確認し、対応するテストコマンドの実行後に再度読み込んでください。')
  })[r.status];
}
function alertEdit(e){return e.kind==='edit' && r.lastTest && (!e.end||e.end>=r.lastTest)}
function label(e){
  if(alertEdit(e)) return t('Recheck','要再確認');
  return ({passed:t('Passed','合格'),failed:t('Failed','失敗'),unknown:t('Unknown','不明'),possible:t('Possible edit','編集の可能性'),compound:t('Indirect','複合実行'),limited:t('Limited','範囲限定'),edit:t('Edit','編集')})[e.status];
}
function render(){
  document.documentElement.lang=ja?'ja':'en';
  const words={
    lang:t('日本語','English'),paste:t('Paste log','貼り付け'),droptext:t('or drop one .jsonl file here · up to 32 MiB','または .jsonl を1件ドロップ（32 MiBまで）'),
    lead:t('Trace edits and test runs in Claude Code or Codex logs. Everything runs in this tab.','Claude Code・Codex のログから、編集とテストの順序を確認。解析はこのブラウザー内で完結します。'),
    mode:sample?t('Sample','サンプル'):t('Local file','読み込み済み'),source:r.source,examples:t('Try a case','例を試す'),
    verdict:verdict(),why:reason(),sequence:t('Event order','記録順'),evidence:t('Run history','実行履歴'),
    help:t('How to find logs & read results','ログの場所と判定の読み方'),issues:t('Report an issue ↗','不具合の報告 ↗'),
    limits:t('Choose a single session from ~/.claude/projects/ or ~/.codex/sessions/ (common CLI locations). Order follows JSONL lines, not elapsed time. The latest recognized run determines the result. Unknown commands, other sessions, hidden scripts and changes outside the log may affect it. A pass is evidence for that run only. Exports omit prompts, paths, arguments and output.','一般的な CLI の保存先は ~/.claude/projects/ と ~/.codex/sessions/ です。1セッション分を選んでください。横軸はログの出現順です。判定は最後に認識したテストが対象です。外部の変更や未対応のコマンドは見落とす場合があり、全テストの合格は保証しません。出力には会話・パス・引数・生の出力を含めません。'),
    dialogTitle:t('Paste a JSONL session','JSONL ログを貼り付け'),analyze:t('Inspect log','解析する')
  };
  for(const [key,value] of Object.entries(words)) $(key).textContent=value;
  $('title').innerHTML=t('Did tests pass <em>after</em><br>the last edit?','最後の編集の<em>あとに</em>、<br>テストは通った？');
  $('local').innerHTML=icon('lock',15)+t('Local only','端末内で解析');
  $('open').innerHTML=icon('folder')+t('Open log','ログを開く');
  $('copy').innerHTML=icon('copy')+t('Copy next step','再確認文をコピー');
  $('md').innerHTML=icon('download')+'Markdown';
  $('png').innerHTML=icon('picture')+'PNG';
  const options={stale:t('Edited after pass','合格後に再編集'),compound:t('Piped output','パイプ経由'),limited:t('Filtered tests','一部だけ実行'),current:t('Retested','再テスト済み')};
  if(!sample) $('example').replaceChildren(new Option(t('Select demo','デモを選択'),'',true,true));
  else $('example').replaceChildren();
  for(const [k,v] of Object.entries(options)) $('example').add(new Option(v,k,false,sample===k));
  $('hero').className='hero '+r.status;
  $('status').innerHTML=icon(r.status==='current'?'passed':r.status==='failed'?'failed':'clock',18)+r.status.toUpperCase();
  $('notice').textContent=[
    r.mixed?t('Multiple sessions detected. Use one at a time.','複数のセッションを検出。1件ずつ読み込んでください。'):'',
    r.malformed?t('Malformed lines: ','形式エラー ')+r.malformed:'',
    r.unmatched?t('Unpaired calls: ','結果のない操作 ')+r.unmatched:'',
    r.gaps?t('Opaque commands: ','詳細不明の操作 ')+r.gaps:''
  ].filter(Boolean).join(' · ');
  const visible=r.events.slice(-7);
  $('window').textContent=visible.length+' / '+r.events.length+t(' latest events',' 件（末尾）');
  $('track').innerHTML=visible.map(e=>'<div class="point '+(alertEdit(e)?'alert':e.status)+'"><b>'+t(e.kind==='edit'?'Edit':e.kind==='test'?'Test':'?',e.kind==='edit'?'編集':e.kind==='test'?'試験':'?')+'</b><i>'+icon(e.kind==='edit'?'edit':e.status,16)+'</i><span>L'+e.line+'</span></div>').join('');
  $('legend').innerHTML=[['#d2e4de',t('Edit','編集')],['#ffa097',t('Failed','失敗')],['#b9f67e',t('Passed','合格')],['#ffcb71',t('Review','要確認')]].map(([c,s])=>'<span style="--c:'+c+'">'+s+'</span>').join('');
  $('counts').innerHTML=[[r.edits,t('Edit signals','編集の記録')],[r.tests,t('Test runs','テスト実行')],[r.laterEdits,t('Edits since test start','最終テスト開始以降の編集')]].map(([n,l])=>'<div class="metric"><b>'+n+'</b>'+l+'</div>').join('');
  renderTable();
}
function renderTable(){
  const list=r.events.slice().reverse().slice(page*12,page*12+12);
  const columns=t(['Log lines','Action','Tool / runner','Observation'],['ログ行','操作','ツール','結果']);
  $('table').innerHTML='<div class="event">'+columns.map(c=>'<span>'+c+'</span>').join('')+'</div>'+list.map(e=>
    '<div class="event"><span><code>'+e.line+' → '+(e.end??'—')+'</code></span><span>'+({edit:t('File edit','編集'),test:t('Test run','テスト'),gap:t('Other','その他')})[e.kind]+'</span><code>'+e.label+'</code><span><i class="'+(alertEdit(e)?'alert':e.status)+'">'+label(e)+'</i></span></div>').join('');
  $('pages').replaceChildren();
  const total=Math.ceil(r.events.length/12);
  if(total>1) for(const step of [-1,0,1]){
    if(!step) { $('pages').append((page+1)+' / '+total);continue; }
    const b=document.createElement('button');
    b.textContent=step===1?t('Older','古い記録'):t('Newer','新しい記録');
    b.disabled=page+step<0||page+step>=total;
    b.onclick=()=>{page+=step;renderTable();$('evidence').scrollIntoView()};
    $('pages').append(b);
  }
}
function message(s){
  $('toast').textContent=s;$('toast').hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2700);
}
function save(blob,ext){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download='aftergreen-'+(sample?'sample-':'')+r.status+'.'+ext;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
function card(){
  const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=630;
  const c=canvas.getContext('2d');
  c.fillStyle='#102e29';c.fillRect(0,0,1200,630);
  function text(s,x,y,size,color='#fff'){
    c.fillStyle=color;c.font='600 '+size+'px system-ui, sans-serif';c.fillText(s,x,y,1060);
  }
  text('✓  Aftergreen',65,80,34,'#c3fa85');
  text((sample?'SAMPLE  /  ':'')+r.source,790,80,24,'#bfd7cb');
  text(r.status.toUpperCase(),65,182,28,r.status==='current'?'#c3fa85':'#ffcb71');
  text(verdict(),65,258,54);
  text(r.edits+t(' edit signals',' 件の編集')+'   /   '+r.tests+t(' test runs',' 回のテスト')+'   /   '+r.laterEdits+t(' edits since test start',' 件が最終テスト開始以降'),65,335,28,'#cee1d5');
  const items=r.events.slice(-10);
  items.forEach((e,i)=>{
    c.fillStyle=alertEdit(e)?'#ffcb71':e.status==='passed'?'#c3fa85':e.status==='failed'?'#ffa097':e.status==='edit'?'#d2e4de':'#ffcb71';
    c.fillRect(65+108*i,410,94,9);
    text(e.kind.toUpperCase(),65+108*i,456,19);
  });
  text('github.com/katayama502/aftergreen',65,573,23,'#bfd7cb');
  text('Log evidence only',900,573,21,'#bfd7cb');
  canvas.toBlob(b=>b&&save(b,'png'));
}
let request=0;
function load(raw,key=''){
  request++;
  $('error').textContent='';
  if(!key && new Blob([raw]).size>32*1024*1024) return invalid();
  const next=Aftergreen.audit(raw);
  if(next.source==='Unknown') return invalid();
  r=next;sample=key;page=0;render();
}
function invalid(){
  $('error').textContent=t('Could not load this session. Use one Claude Code or Codex JSONL file up to 32 MiB. The previous report is still shown.','読み込めませんでした。32 MiB以内の Claude Code または Codex の JSONL を1件選択してください。下には直前の結果を表示しています。');
}
async function read(files){
  const id=++request;
  if(files.length!==1||files[0].size>32*1024*1024) return invalid();
  try { const raw=await files[0].text(); if(id===request) load(raw); }
  catch { if(id===request) invalid(); }
}
$('file').onchange=()=>{read(Array.from($('file').files));$('file').value=''};
$('open').onclick=()=>$('file').click();
$('example').onchange=e=>{if(e.target.value) load(demos[e.target.value],e.target.value)};
$('lang').onclick=()=>{ja=!ja;render()};
$('paste').onclick=()=>{$('dialog').showModal();$('input').focus()};
$('dialog').onclose=()=>{$('input').value=''};
$('cancel').onclick=()=>$('dialog').close();
$('analyze').onclick=()=>{const v=$('input').value;$('dialog').close();load(v)};
document.ondragover=e=>{e.preventDefault();$('drop').classList.add('over')};
document.ondragleave=()=>$('drop').classList.remove('over');
document.ondrop=e=>{e.preventDefault();$('drop').classList.remove('over');read(e.dataTransfer.files)};
$('md').onclick=()=>save(new Blob([sample?'**Synthetic sample**\n\n':'',Aftergreen.markdown(r)],{type:'text/markdown'}),'md');
$('png').onclick=card;
$('copy').onclick=async()=>{
  const s=(sample?'[DEMO] ':'')+'Aftergreen · '+r.status+'\n'+reason()+'\n'+t('Report the exact command, scope, exit code and any skipped tests. If the code changes, verify it again.','実行コマンド、対象範囲、終了コード、スキップ件数を報告してください。再編集した場合はもう一度検証してください。');
  try {await navigator.clipboard.writeText(s);message(t('Next step copied','再確認文をコピーしました'))}
  catch {window.prompt(t('Copy this next step','再確認文をコピー'),s)}
};
render();
