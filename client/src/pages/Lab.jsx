import { useEffect, useMemo, useRef, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { EditorView, keymap } from '@codemirror/view';
import { Prec } from '@codemirror/state';
import { api } from '../api.js';
import { Alert, PageHeader, Empty } from '../components/ui.jsx';

const editorScrollTheme = EditorView.theme({
  '&': { height: '100%', minHeight: '0' },
  '.cm-scroller': { overflowY: 'scroll', overflowX: 'auto', minHeight: '0' },
  '.cm-content': { minHeight: '100%' },
});

const LANGUAGES = [
  {id:'c',label:'C',file:'main.c',starter:'#include <stdio.h>\n\nint main(void) {\n    printf("Hello, HR Zone!\\n");\n    return 0;\n}\n'},
  {id:'cpp',label:'C++',file:'main.cpp',starter:'#include <iostream>\nusing namespace std;\n\nint main() {\n    cout << "Hello, HR Zone!" << endl;\n    return 0;\n}\n'},
  {id:'python',label:'Python 3',file:'main.py',starter:'name = "HR Zone"\nprint(f"Hello, {name}!")\n'},
  {id:'java',label:'Java',file:'Main.java',starter:'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, HR Zone!");\n    }\n}\n'},
  {id:'javascript',label:'JavaScript',file:'main.js',starter:'const name = "HR Zone";\nconsole.log(`Hello, ${name}!`);\n'},
  {id:'mysql',label:'MySQL',file:'query.sql',starter:'CREATE TABLE students (\n  id INT PRIMARY KEY,\n  name VARCHAR(50),\n  marks INT\n);\n\nINSERT INTO students VALUES (1, "Aarav", 92), (2, "Mira", 86);\nSELECT * FROM students;\n'},
  {id:'react',label:'React',file:'App.jsx',starter:'function App() {\n  const [count, setCount] = React.useState(0);\n  return (\n    <main style={{fontFamily: "Arial", padding: 24}}>\n      <h1>Hello, HR Zone!</h1>\n      <p>Your first interactive React component.</p>\n      <button onClick={() => setCount(count + 1)}>Clicked {count} times</button>\n    </main>\n  );\n}\n'}
];
const reactDocument = (code) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src https://unpkg.com https://cdn.jsdelivr.net 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data: https:; connect-src 'none';"><style>body{font-family:system-ui,-apple-system,Arial,sans-serif;margin:0;padding:14px;color:#1e293b;background:#fff}#root{min-height:80px}button{padding:9px 14px;border:0;border-radius:8px;background:#f47732;color:white;font-weight:600;cursor:pointer}input{padding:7px 10px;border:1px solid #cbd5e1;border-radius:8px}#error{color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:10px 12px;font-family:monospace;font-size:12px;white-space:pre-wrap;display:none}</style></head><body><div id="root"></div><div id="error"></div><script>(function(){
var errBox=document.getElementById('error');
function showErr(e){errBox.style.display='block';errBox.textContent=(e&&(e.message||e.stack))||String(e);}
window.onerror=function(m){showErr(m);};
function loadScript(urls){return new Promise(function(resolve,reject){var i=0;function next(){if(i>=urls.length){reject(new Error('Could not load required preview library from the available CDNs. Check your internet connection, DNS or firewall.'));return;}var s=document.createElement('script');s.src=urls[i++];s.onload=resolve;s.onerror=next;document.head.appendChild(s);}next();});}
async function boot(){
try{
await loadScript(['https://unpkg.com/react@18.3.1/umd/react.development.js','https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.development.js']);
await loadScript(['https://unpkg.com/react-dom@18.3.1/umd/react-dom.development.js','https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.development.js']);
await loadScript(['https://unpkg.com/@babel/standalone@7.25.6/babel.min.js','https://cdn.jsdelivr.net/npm/@babel/standalone@7.25.6/babel.min.js']);
if(typeof React==='undefined'||typeof ReactDOM==='undefined'||typeof Babel==='undefined')throw new Error('React, ReactDOM or Babel failed to initialise.');
var src=${JSON.stringify(code).replace(/<\/script/gi, '<\\/script')};
var badImport=src.match(/^\\s*import\\s+[^;\\n]*?from\\s+['"](?!react['"]|react-dom['"])([^'"]+)['"]/m);
if(badImport)throw new Error('Unsupported import "'+badImport[1]+'". This is a browser JSX preview, not a full Vite/npm environment.');
src=src.replace(/^\\s*import\\s+.*?;?\\s*$/gm,'').replace(/\\bexport\\s+default\\s+function\\s+/g,'function ').replace(/\\bexport\\s+default\\s+App\\s*;?/g,'').replace(/\\bexport\\s+/g,'');
var compiled=Babel.transform(src,{presets:['react']}).code;
var fn=new Function('React','ReactDOM','useState','useEffect','useRef','useMemo','useCallback','Fragment',compiled+'\\nif(typeof App==="undefined"){throw new Error("Define a React component named App (e.g. function App() { ... } or const App = () => ...).");}ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(App));');
fn(React,ReactDOM,React.useState,React.useEffect,React.useRef,React.useMemo,React.useCallback,React.Fragment);
}catch(e){showErr(e);}
}
boot();
})();<\/script></body></html>`;

export default function Lab() {
  const [language,setLanguage]=useState('cpp');
  const [code,setCode]=useState(LANGUAGES[1].starter);
  const [stdin,setStdin]=useState('');
  const [name,setName]=useState('My program');
  const [currentId,setCurrentId]=useState(null);
  const [result,setResult]=useState(null);
  const [running,setRunning]=useState(false);
  const [status,setStatus]=useState(null);
  const [saved,setSaved]=useState([]);
  const [msg,setMsg]=useState({type:'success',text:''});
  const view=useRef(null);
  const runRef=useRef(null);
  const selected=LANGUAGES.find(x=>x.id===language);
  const [checking,setChecking]=useState(false);
  const [copied,setCopied]=useState(false);
  const [showDiag,setShowDiag]=useState(false);
  const [previewCode,setPreviewCode]=useState(LANGUAGES[1].starter);
  const [previewNonce,setPreviewNonce]=useState(0);
  useEffect(()=>{api.get('/lab/status').then(setStatus).catch(()=>{});api.get('/lab/programs').then(setSaved).catch(()=>{});},[]);
  useEffect(()=>{
    if(language!=='react')return undefined;
    const t=setTimeout(()=>setPreviewCode(code),450);
    return ()=>clearTimeout(t);
  },[code,language]);
  const dirty = code !== selected.starter && code.trim().length > 0;
  useEffect(() => {
    if (!dirty) return undefined;
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);
  const copyCode = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1600); }
    catch { flash('error', 'Clipboard copy was blocked by this browser.'); }
  };
  const recheck=async()=>{setChecking(true);try{setStatus(await api.get('/lab/status?refresh=1'));}catch(e){flash('error',e.message);}finally{setChecking(false);}};
  const info=status?.languages?.find(x=>x.id===language);
  const changeLanguage=(l)=>{
    const unchanged=code===selected.starter||!code.trim();
    if(!unchanged&&!window.confirm('Switching language replaces the code in the editor. Save it first if you want to keep it. Switch anyway?'))return;
    setLanguage(l);setCode(LANGUAGES.find(x=>x.id===l).starter);setResult(null);setCurrentId(null);
  };
  const extensions=useMemo(()=>[editorScrollTheme,...(['c','cpp','java','javascript'].includes(language)?[cpp()]:[]),Prec.highest(keymap.of([{key:'Mod-Enter',run:()=>{runRef.current?.();return true;}}]))],[language]);
  const run=async()=>{
    if(running)return;
    setRunning(true);setResult(null);
    try{
      if(language==='react'){setResult({ok:true,stage:'preview',stdout:'React preview refreshed below.'});return;}
      setResult(await api.post('/lab/run',{language,code,stdin}));
    }catch(e){setResult({ok:false,stage:'error',stderr:e.message});}
    finally{setRunning(false);}
  };
  runRef.current=run;
  const flash=(type,text)=>setMsg({type,text});
  const save=async()=>{
    try{const p=await api.post('/lab/programs',{id:currentId,title:name,code,language});setCurrentId(p._id);setSaved(await api.get('/lab/programs'));flash('success','Program saved to your library.');}
    catch(e){flash('error',e.message);}
  };
  const open=(p)=>{const lang=LANGUAGES.some(x=>x.id===p.language)?p.language:'cpp';setLanguage(lang);setCode(p.code);setName(p.title);setCurrentId(p._id);setResult(null);window.scrollTo({top:0,behavior:'smooth'});};
  const remove=async(p)=>{if(!window.confirm(`Delete "${p.title}"?`))return;await api.del(`/lab/programs/${p._id}`);if(currentId===p._id)setCurrentId(null);setSaved(await api.get('/lab/programs'));};
  const download=()=>{const url=URL.createObjectURL(new Blob([code],{type:'text/plain'}));const a=document.createElement('a');a.href=url;a.download=`${name.replace(/[^\w-]+/g,'_')||'program'}${selected.file.slice(selected.file.lastIndexOf('.'))}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  return <>
    <PageHeader title="Virtual Lab" subtitle="One workspace. Seven ways to build. Select a language, write code and run it.">
      <div className="actions" style={{alignItems:'center'}}>
        <span className={`badge ${info?.available===false?'badge-red':'badge-green'}`}>{info?.available===false?'Runtime not configured':info?.version||selected.label}</span>
        <button type="button" className="btn btn-sm btn-outline" onClick={()=>setShowDiag(v=>!v)}>🔍 {showDiag?'Hide diagnostics':'Runtime diagnostics'}</button>
      </div>
    </PageHeader>
    {showDiag&&(
      <div className="card" style={{marginBottom:'1rem'}}>
        <div className="card-head">
          <h3>Runtime Diagnostics</h3>
          <button type="button" className="btn btn-sm btn-outline" onClick={recheck} disabled={checking}>{checking?'Checking…':'↻ Check runtimes'}</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Language</th><th>Status</th><th>Version</th><th>Resolved Path</th><th>Details / Setup</th></tr></thead>
            <tbody>
              {(status?.languages||[]).map(l=>(
                <tr key={l.id}>
                  <td><strong>{l.label}</strong></td>
                  <td><span className={`badge ${l.available?'badge-green':'badge-red'}`}>{l.available?'Ready':'Missing / Error'}</span></td>
                  <td>{l.version||'—'}</td>
                  <td style={{fontFamily:'var(--mono)',fontSize:'.78rem'}}>{l.resolvedPath||'—'}</td>
                  <td className="muted" style={{fontSize:'.82rem'}}>{l.available?(l.lastCheckedAt?`Checked ${new Date(l.lastCheckedAt).toLocaleTimeString('en-IN')}`:'Ready'):`${l.problem||''} ${l.hint||''}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )}
    <Alert type={msg.type} onClose={()=>setMsg({type:'success',text:''})}>{msg.text}</Alert>
    <div className="card">
      <div className="lab-bar">
        <select aria-label="Programming language" value={language} onChange={e=>changeLanguage(e.target.value)}>
          {LANGUAGES.map(l=><option value={l.id} key={l.id}>{l.label}</option>)}
        </select>
        <input className="grow" aria-label="Program name" value={name} onChange={e=>setName(e.target.value)} maxLength={80} placeholder="Program name"/>
        <button className="btn btn-outline" onClick={copyCode}>{copied?'✓ Copied':'📋 Copy'}</button>
        <button className="btn btn-outline" onClick={save}>💾 Save</button>
        <button className="btn btn-outline" onClick={download}>⬇ Download</button>
        <button className="btn btn-outline" onClick={()=>{setCode(selected.starter);setResult(null);setCurrentId(null);}}>↺ Reset</button>
        {language==='react'
          ? <button className="btn" onClick={()=>{setPreviewCode(code);setPreviewNonce(n=>n+1);}}>▶ Refresh preview</button>
          : <button className="btn" onClick={run} disabled={running}>{running?'Running…':'▶ Run code'}</button>}
      </div>
      {info?.available===false&&<Alert type="error"><strong>{selected.label} is not ready on the server.</strong>{' '}{info.problem||'The runtime is not installed or configured.'}{info.hint&&<><br/><span style={{opacity:.85}}>{info.hint}</span></>}{' '}<button className="btn btn-sm btn-outline" style={{marginLeft:8}} onClick={recheck} disabled={checking}>{checking?'Checking…':'Check again'}</button></Alert>}
      {language==='mysql'&&info?.available!==false&&<Alert type="info">MySQL runs your whole script in a fresh, private database that is deleted afterwards. Use CREATE TABLE, INSERT, SELECT, UPDATE, DELETE, JOIN and so on. Tables do not stay between runs.</Alert>}
      {language==='react'&&<Alert type="info">React JSX Preview: runs in-browser with React 18.3.1 &amp; Babel 7.25.6 (requires internet for CDN). Not a full Vite/npm project.</Alert>}
      <div className="lab-grid">
        <div className="win">
          <div className="win-bar"><i/><i/><i/><span>{selected.file}</span><span className="right">{selected.label}</span></div>
          <div className="editor-host">
            <CodeMirror value={code} height="100%" minHeight="100%" extensions={extensions} onChange={setCode} onCreateEditor={v=>{view.current=v;}} basicSetup={{foldGutter:false,autocompletion:true,highlightActiveLine:true}}/>
          </div>
        </div>
        <div className="lab-side">
          {language!=='react'&&language!=='mysql'&&<div className="stdin-box"><div className="field" style={{margin:0}}><label>{language==='javascript'?'Program input (read each line with input())':'Program input (stdin)'}</label><textarea value={stdin} onChange={e=>setStdin(e.target.value)} placeholder={language==='javascript'?'Example: 12':'Example: 12 30'} spellCheck={false}/></div></div>}
          <div className="win console">
            <div className="win-bar"><i/><i/><i/><span>{language==='react'?'Preview':'Console'}</span></div>
            {language==='react'?<iframe key={previewNonce} title="React JSX preview" sandbox="allow-scripts" srcDoc={reactDocument(previewCode)} style={{width:'100%',flex:1,minHeight:360,border:0,background:'#fff'}}/>:
              <pre className="console-body">{running?<span className="dim">Running…</span>:!result?<span className="dim">Your output will appear here. Press Run code or Ctrl + Enter.</span>:<><span className={result.ok?'':'bad'}>{result.stdout||''}{result.stderr?`\n${result.stderr}`:''}{result.warnings?`\n${result.warnings}`:''}{!result.stdout&&!result.stderr&&!result.warnings?'(Finished without output)':''}</span></>}</pre>}
            {result&&language!=='react'&&result.stage==='run'&&<div className="run-meta"><span className="badge">{result.ok?'✔ Finished':'✖ Stopped'}</span><span className="badge">exit code {result.exitCode??'-'}</span><span className="badge">run {result.runMs} ms</span></div>}
          </div>
        </div>
      </div>
    </div>
    <div className="card">
      <div className="card-head"><h3>My saved programs</h3><span className="muted">{saved.length} / 30</span></div>
      {saved.length===0?<Empty icon="🗂️" title="Nothing saved yet">Write a program and press Save to keep it in your library.</Empty>:
        <div className="saved-list">{saved.map(p=><div className="saved-item" key={p._id}><button className="open" onClick={()=>open(p)}><strong>{p.title}</strong><span className="muted">{(LANGUAGES.find(l=>l.id===p.language)?.label)||'C++'} · {new Date(p.updatedAt).toLocaleDateString('en-IN',{day:'2-digit',month:'short'})}</span></button><button className="icon-btn" onClick={()=>remove(p)} aria-label="Delete">🗑</button></div>)}</div>}
    </div>
  </>;
}
