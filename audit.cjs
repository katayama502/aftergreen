'use strict';
// Shared by the CLI and the offline page. Never execute a recorded command.
// Only fixed labels, counts and line numbers cross the report boundary.
const Aftergreen = (() => {
  const engines = [
    ['npm test', /^(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?(?:test|t)\b/i],
    ['pytest', /^(?:(?:uv run|poetry run) )?(?:python[3.]* -m )?pytest\b/i],
    ['unittest', /^python[3.]* -m unittest\b/i],
    ['vitest', /^(?:(?:npx|pnpm exec|bunx|yarn) )?vitest(?: run)?\b/i],
    ['jest', /^(?:(?:npx|pnpm exec|bunx|yarn) )?jest\b/i],
    ['playwright', /^(?:(?:npx|pnpm exec|bunx|yarn) )?playwright test\b/i],
    ['node --test', /^node --test\b/i],
    ['go test', /^go test\b/i],
    ['cargo test', /^cargo test\b/i],
    ['dotnet test', /^dotnet test\b/i],
    ['make test', /^make test\b/i],
    ['rspec', /^(?:bundle exec )?rspec\b/i]
  ];
  const str = x => typeof x === 'string' ? x : '';
  const array = x => Array.isArray(x) ? x : [];
  function json(s) {
    if (s && typeof s === 'object') return s;
    try { return JSON.parse(s) || {}; } catch { return {}; }
  }
  function command(input) {
    let cmd = input?.cmd ?? input?.command ?? input;
    if (Array.isArray(cmd)) {
      cmd = /^.*(?:bash|zsh|sh)$/.test(str(cmd[0])) && /^-[a-z]*c$/.test(str(cmd[1]))
        ? cmd[2] : cmd.map(str).join(' ');
    }
    const raw = str(cmd).trim();
    if (raw.length>65536) return '';
    const wrapped = raw.match(/^(?:\/[\w.-]+)*\/?(?:bash|zsh|sh)\s+-[a-z]*c\s+(?:'([^']*)'|"([^"]*)")$/);
    return wrapped ? wrapped[1] ?? wrapped[2] : raw;
  }
  function classify(cmd) {
    const normalized = cmd.replace(/^(?:[A-Z_]+\w*=[\w.-]+\s+)*/, '').replace(/[ \t]+/g, ' ');
    const compound = /[|;&\n<>$#\x60]/.test(normalized);
    const pieces = normalized.split(/[|;&\n]/);
    for (const part of pieces) {
      for (const [name, re] of engines) {
        const match = part.trim().match(re);
        if (!match) continue;
        const tail = part.trim().slice(match[0].length).trim();
        // Unfamiliar options or arguments narrow our confidence in the scope.
        const scoped = tail.split(' ').some(x => x &&
          !/^(?:--|-q+|-v+|--quiet|--verbose|--ci|--runInBand|--run|--all|--workspace|--no-color)$/.test(x) &&
          !(name === 'go test' && x === './...'));
        const label = name === 'npm test' ? match[0].split(' ')[0].toLowerCase() + ' test' : name;
        return {kind:'test', label, compound, scoped:scoped || (name === 'go test' && !tail.includes('./...'))};
      }
    }
    if (/\b(?:apply_patch|tee|mv|cp|rm|touch|mkdir|rmdir|truncate|patch)\b|\bsed\s+[^;\n]*-i|\bgit\s+(?:restore|reset|checkout|switch|apply|pull|merge|rebase|stash|cherry-pick)\b|(?:^|[^2])>>?(?!&)|\b(?:writeFile|write_text|write_bytes)\b/.test(cmd))
      return {kind:'edit', label:'Shell', possible:true};
    if (!compound && /^(?:ls|pwd|cat|head|tail|rg|grep|wc|which|git (?:show|log|diff|status|rev-parse))\b/.test(normalized)) return null;
    return {kind:'gap', label:'Shell'};
  }

  function result(output, error) {
    let raw = Array.isArray(output) ? output.map(x=>str(x?.text)).join('\n') : str(output);
    const obj = json(output);
    const exit = obj?.metadata?.exit_code ?? obj?.exit_code;
    let code = Number.isInteger(exit) ? exit : undefined;
    if (typeof obj?.output === 'string') raw = obj.output;
    raw = raw.replace(/\x1b\[[0-9;]*m/g, '');
    const m = raw.slice(0,512).match(/^(?:Process exited with code|Exit code:?|Command exited with code)\s*(-?\d+)\s*$/im);
    if (code === undefined && m) code = Number(m[1]);
    const fail = !!error || (code !== undefined && code !== 0) ||
      /(?:\b[1-9]\d* (?:failed|errors?|failures?)\b|^[✖ℹ# ]*fail\s+[1-9]|^FAIL(?:\s|$)|test result: FAILED|^not ok\b|^Script failed|^FAILED\b|\b[1-9]\d* errors? during collection)/im.test(raw);
    const empty = /\bno tests? (?:found|ran|collected|to run)\b/i.test(raw);
    const summary = !empty && /\b[1-9]\d* (?:tests? )?passed\b|^[ℹ# ]*pass\s+[1-9]\d*\b|^ok\s+\S+\s+[\d.]+s|\b[1-9]\d* examples?, 0 failures|^Ran [1-9]\d* tests? [\s\S]{0,120}\bOK\b|Passed!\s+-\s+Failed:\s+0,\s+Passed:\s+[1-9]/im.test(raw);
    const skip = /\b[1-9]\d* (?:skipped|pending|ignored|deselected|todo)\b|^[ℹ# ]*(?:skipped|todo)\s+[1-9]/im.test(raw);
    return {fail, summary, skip, zero:code === 0, running:/Process running with session ID|Script running with cell ID/i.test(raw)};
  }

  function audit(text) {
    if (typeof text !== 'string') throw new TypeError('Expected JSONL text');
    const events = [], calls = new Map(), sources = new Set(), sessions = new Set();
    let malformed = 0, unmatched = 0, line = 0;
    function add(id, data, source) {
      sources.add(source);
      if (!data) return;
      const e = {...data, line, end:null, status:'pending'};
      events.push(e);
      if (typeof id === 'string' && id) calls.set(id,e);
    }
    function finish(id, out, err) {
      const e = calls.get(id);
      if (!e) return;
      calls.delete(id);
      e.end = line;
      const r = result(out,err);
      if (e.kind === 'gap') { e.status='unknown'; return; }
      if (e.kind === 'edit') {
        e.status = e.possible || r.fail || r.running ? 'possible' : 'edit';
        return;
      }
      e.status = r.fail ? 'failed' : e.compound ? 'compound' :
        r.running || !r.summary || (!r.zero && !e.claude) ? 'unknown' :
        e.scoped || r.skip ? 'limited' : 'passed';
    }
    function codex(p) {
      const id = p.call_id;
      if (['function_call_output','custom_tool_call_output'].includes(p.type)) {
        finish(id,p.output,p.status==='failed'); return;
      }
      if (!['function_call','custom_tool_call','local_shell_call'].includes(p.type)) return;
      let data;
      if (p.name === 'apply_patch') data = {kind:'edit',label:'Patch'};
      else if (['shell','shell_command','exec_command'].includes(p.name) || p.type==='local_shell_call')
        data = classify(command(p.action || json(p.arguments)));
      else if (p.name === 'exec') {
        // Code-mode wrappers are JavaScript. Never evaluate them or guess exit
        // codes from another call. Attribute only a single literal command.
        const js = str(p.input);
        const matches = js.match(/\bexec_command\s*\(/g) || [];
        const literal = js.match(/\bexec_command\s*\(\s*\{\s*["']?cmd["']?\s*:\s*("(?:[^"\\]|\\.)*"|'[^'\\]*')\s*[,}]/);
        if (/\bapply_patch\s*\(/.test(js)) data={kind:'edit',label:'Patch',possible:true};
        else if (matches.length===1 && literal) {
          const cmd = literal[1][0] === '"' ? json(literal[1]) : literal[1].slice(1,-1);
          data = classify(str(cmd));
          if (data?.kind==='test') data.compound = true;
        } else data={kind:'gap',label:'Code mode'};
      } else if (!['update_plan','view_image','list_mcp_resources','request_user_input'].includes(p.name))
        data={kind:'gap',label:'Other tool'};
      add(id || p.id,data,'Codex');
    }
    for (const raw of text.split('\n')) {
      line++;
      if (!raw.trim()) continue;
      let row;
      try { row=JSON.parse(raw.trim()); } catch { malformed++; continue; }
      if (!row || Array.isArray(row) || typeof row !== 'object') { malformed++; continue; }
      if (row.type==='session_meta') sources.add('Codex');
      if (['assistant','user'].includes(row.type) && row.message?.content) sources.add('Claude Code');
      const sid = row.sessionId || (row.type==='session_meta' && row.payload?.id);
      if (typeof sid === 'string') sessions.add(sid);
      if (row.type==='response_item' && row.payload) codex(row.payload);
      if (row.type==='item.started' && row.item?.type==='command_execution') {
        add(row.item.id,classify(command(row.item)), 'Codex');
      }
      if (row.type==='item.completed' && row.item) {
        const i=row.item;
        if (i.type==='file_change' || i.type==='command_execution') {
          if (!calls.has(i.id)) add(i.id,i.type==='file_change'?{kind:'edit',label:'Patch'}:classify(command(i)), 'Codex');
          finish(i.id,{output:i.aggregated_output,exit_code:i.exit_code},i.status!=='completed' || (i.type==='command_execution' && i.exit_code!==null && i.exit_code!==undefined && i.exit_code!==0));
        }
      }
      for (const b of array(row.message?.content)) {
        if (b?.type==='tool_use') {
          let data;
          if (['Edit','Write','MultiEdit','NotebookEdit'].includes(b.name)) data={kind:'edit',label:b.name};
          else if (['Bash','PowerShell'].includes(b.name)) data=classify(command(b.input));
          else if (!['Read','Glob','Grep','TodoWrite','WebSearch','WebFetch','AskUserQuestion'].includes(b.name))
            data={kind:'gap',label:'Other tool'};
          if (data) data.claude=true;
          add(b.id,data,'Claude Code');
        } else if (b?.type==='tool_result') finish(b.tool_use_id,b.content,b.is_error);
      }
    }
    for (const e of events) {
      delete e.claude;
      if (e.end===null) { unmatched++; e.status=e.kind==='edit'?'possible':'unknown'; }
    }
    const tests = events.filter(e=>e.kind==='test'), edits=events.filter(e=>e.kind==='edit');
    const last=tests.at(-1), edit=edits.at(-1);
    // A run must start strictly after the edit *finished*. A concurrent
    // edit can make even a test that finishes later out of date.
    const after = last ? edits.filter(e=>!e.end || e.end>=last.line) : [];
    const mixed = sessions.size>1 || sources.size>1;
    const gaps = events.filter(e=>e.kind==='gap');
    const ambiguous = mixed || malformed>0 || unmatched>0 ||
      (last && (gaps.some(e=>e.end>=last.line) ||
        tests.some(e=>e!==last && e.end>=last.line)));
    let status = 'none';
    if (last) {
      if (last.status==='failed') status='failed';
      else if (last.status==='passed' && after.length) status='stale';
      else if (last.status==='passed') status=ambiguous?'unknown':'current';
      else status=last.status;
    }
    if (mixed) status='unknown';
    return {status, source:[...sources].join(' + ') || 'Unknown', tests:tests.length,
      edits:edits.length, lastTest:last?.line ?? null, lastEdit:edit?.line ?? null,
      laterEdits:after.length, malformed, unmatched, mixed, gaps:gaps.length, events};
  }
  const advice = {
    stale:'Run the project tests again after the last change.',
    failed:'Review the failure and rerun the tests on the latest code.',
    none:'No supported test command found. Check the input and run the project tests.',
    limited:'Check the test selection and skips. Run the intended suite.',
    compound:'Run the test command on its own and capture its exit status.',
    unknown:'Check the original log and rerun with an explicit test summary and exit code.',
    current:'A passing run is visible. Confirm the intended scope before merging.'
  };
  function markdown(r) {
    const rows = r.events.map(e=>'| '+[e.line,e.end??'—',e.label,e.status].join(' | ')+' |');
    return ['## Aftergreen · '+r.status.toUpperCase(), '', advice[r.status], '',
      r.source+' · '+r.tests+' test runs · '+r.edits+' possible or observed edits · '+r.laterEdits+' overlapping or later edits',
      'Malformed rows: '+r.malformed+' · Unpaired calls: '+r.unmatched+' · Opaque tools: '+r.gaps+' · Mixed: '+r.mixed,'',
      '| Start line | Result line | Tool | Observation |','|---:|---:|---|---|',...rows,'',
      'Based only on recognized events in one log. Does not establish coverage or current repository state.',
      'https://github.com/katayama502/aftergreen',''].join('\n');
  }
  return {audit, markdown, advice};
})();
if (typeof module !== 'undefined') module.exports=Aftergreen;
