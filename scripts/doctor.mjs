import { spawn } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { configuredDataProvider, PROJECT_ROOT } from '../src/provider.mjs';

const required = ['start_investigation','get_investigation','follow_up_pool','finish_investigation','inspect_liquidity_events','list_incidents','review_incident','list_investigations','start_queued_investigation','verify_transaction_reference','observe_migrations','inspect_promotion_context'];
const result = { node: process.versions.node, nodeSupported: Number(process.versions.node.split('.')[0]) >= 24,
  providerRequestsMade: 0, modelRequestsMade: 0, checks: [] };
try {
  const provider = configuredDataProvider(); result.dataConfiguration = provider.access;
  let envMode = null;
  try { envMode = (await stat(join(PROJECT_ROOT,'.env'))).mode & 0o777; }
  catch (error) { if(error.code !== 'ENOENT') throw error; }
  result.privateEnv = { present: envMode !== null, permissions: envMode === null ? 'not_applicable' : process.platform === 'win32' ? 'not_checked_on_windows' : envMode === 0o600 ? '0600' : 'check_permissions' };
  const protocol = await new Promise((resolve,reject) => {
    const child = spawn(process.execPath,[join(PROJECT_ROOT,'scripts','mcp.mjs')],{cwd:PROJECT_ROOT,stdio:['pipe','pipe','pipe']});
    let output=''; let settled = false;
    const timeout = setTimeout(()=>{child.kill();if(!settled){settled=true;reject(new Error('Local MCP discovery timed out.'));}},8000);
    child.stdout.on('data',chunk=>{output+=chunk;if(output.length>100000){child.kill();if(!settled){settled=true;reject(new Error('Local MCP discovery returned too much output.'));}}});
    child.stderr.resume();
    child.on('error',()=>{clearTimeout(timeout);if(!settled){settled=true;reject(new Error('Could not start the local MCP server.'));}});
    child.on('close',code=>{clearTimeout(timeout);if(settled)return;settled=true;
      if(code!==0){reject(new Error('Local MCP discovery failed.'));return;}
      try{resolve(output.trim().split('\n').map(JSON.parse));}catch{reject(new Error('Local MCP output was not protocol JSON.'));}
    });
    const requests=[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25'}},{jsonrpc:'2.0',id:2,method:'tools/list'},{jsonrpc:'2.0',id:3,method:'prompts/list'}];
    child.stdin.end(requests.map(x=>JSON.stringify(x)).join('\n')+'\n');
  });
  const tools = protocol.find(r=>r.id===2)?.result?.tools ?? [];
  const prompts = protocol.find(r=>r.id===3)?.result?.prompts ?? [];
  result.mcp = { discoveredTools: tools.length, missingWorkflowTools: required.filter(name=>!tools.some(tool=>tool.name===name)), investigationPrompt: prompts.some(p=>p.name==='investigate_solana_liquidity'),
    command:process.execPath,args:[join(PROJECT_ROOT,'scripts','mcp.mjs')],nativeClientConnection:'not_verified_by_this_check' };
  result.ok = result.nodeSupported && tools.length===15 && !result.mcp.missingWorkflowTools.length && result.mcp.investigationPrompt && result.privateEnv.permissions!=='check_permissions';
  result.note = 'This checks local setup and MCP discovery only. It does not verify provider authentication, native client activation, AI decisions or a completed investigation.';
} catch { result.ok=false; result.error='Setup could not be verified. Check Node 24+, the private .env format if present, and local MCP startup. No credentials are printed.'; }
console.log(JSON.stringify(result,null,2));
if(!result.ok)process.exitCode=1;
