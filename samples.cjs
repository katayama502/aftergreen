'use strict';
// Synthetic examples. No real sessions, prompts, file contents or user identifiers.
function examples() {
  function claude(steps) {
    const rows=[];
    steps.forEach(([name,command,out,error],i)=>{
      const id='tool_'+i;
      rows.push({type:'assistant',message:{content:[{type:'tool_use',id,name,input:{command}}]}});
      rows.push({type:'user',message:{content:[{type:'tool_result',tool_use_id:id,content:out||'OK',is_error:!!error}]}});
    });
    return rows.map(r=>JSON.stringify(r)).join('\n');
  }
  function codex(steps) {
    const rows=[];
    steps.forEach(([cmd,out,code=0],i)=>{
      const call_id='call_'+i;
      const item=payload=>rows.push({type:'response_item',payload:{...payload,call_id}});
      item(cmd ? {type:'function_call',name:'exec_command',arguments:JSON.stringify({cmd})}
        : {type:'custom_tool_call',name:'apply_patch',input:'*** Begin Patch\n*** Update File: demo.py\n@@\n-a\n+b\n*** End Patch'});
      item({type:cmd?'function_call_output':'custom_tool_call_output',output:'Process exited with code '+code+'\nOutput:\n'+(out||'OK')});
    });
    return rows.map(r=>JSON.stringify(r)).join('\n');
  }
  const initial=[['Write'],['Edit'],['Bash','npm test','1 failed, 11 passed',true],['Edit'],['Bash','npm test','12 passed']];
  return {
    stale:claude([...initial,['Edit'],['Write']]),
    compound:codex([[null],['pytest','1 failed',1],[null],['pytest | tail -1','14 passed']]),
    limited:claude([...initial,['Edit'],['Bash','npx jest auth.spec.js','2 passed']]),
    current:codex([[null],['pytest','1 failed',1],[null],[null],['pytest -q','26 passed']])
  };
}
if (typeof module !== 'undefined') module.exports=examples;
