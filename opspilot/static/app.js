'use strict';
const $ = id => document.getElementById(id);
const labels = {
  inspect_upstream:'Inspect upstream health',
  inspect_latency:'Inspect request latency',
  inspect_certificate:'Inspect certificate metadata',
  inspect_order:'Inspect synthetic order event'
};
const state = {token:$('identity').value, user:null, incidents:[], selected:null, docs:[], generation:0};
function make(tag,text,cls) {
  const el=document.createElement(tag);
  if(text !== undefined) el.textContent=String(text);
  if(cls) el.className=cls;
  return el;
}
function button(text,handler,cls='small'){
  const el=make('button',text,cls);el.type='button';
  el.addEventListener('click',async()=>{el.disabled=true;try{await handler()}catch(e){message(e.message,true)}finally{el.disabled=false}});
  return el;
}
function message(value,error=false){
  const n=$('notice');n.hidden=!value;n.textContent=value;n.classList.toggle('error',error);
}
async function api(path,options={}){
  const response=await fetch(path,{...options,headers:{Authorization:'Bearer '+state.token,'Content-Type':'application/json',...options.headers}});
  const data=await response.json().catch(()=>({detail:'Unexpected response'}));
  if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:JSON.stringify(data.detail));
  return data;
}
const post=(path,body={})=>api(path,{method:'POST',body:JSON.stringify(body)});
const fmt=t=>new Date(t*1000).toLocaleString();
function empty(el,text){el.replaceChildren(make('p',text,'empty'))}
function stats(){
  const items=[['INCIDENTS',state.incidents.length,'In this tenant'],['KNOWLEDGE',state.docs.filter(d=>!d.quarantined).length,'Searchable sources'],['CONTROL','Human gate','No external writes']];
  $('stats').replaceChildren(...items.map(([name,value,sub])=>{
    const card=make('div',undefined,'stat');card.append(make('span',name,'eyebrow'),make('strong',value),make('small',sub));return card;
  }));
}
async function refresh(reset=false){
  const generation=++state.generation;
  const [user,incidents,docs]=await Promise.all([api('/api/me'),api('/api/incidents'),api('/api/docs')]);
  if(generation!==state.generation)return;
  state.user=user;state.incidents=incidents;state.docs=docs;
  $('whoami').textContent=user.tenant_name+' / '+user.actor+' · '+user.role;
  if(reset||!incidents.some(i=>i.id===state.selected))state.selected=incidents[0]?.id??null;
  stats();renderList();renderDocs();await Promise.all([renderDetail(),renderAudit()]);
}
function renderList(){
  const list=$('incident-list');
  list.replaceChildren(...state.incidents.map(i=>{
    const el=button('',async()=>{state.selected=i.id;renderList();await renderDetail()},'incident-select'+(i.id===state.selected?' active':''));
    el.setAttribute('aria-pressed',String(i.id===state.selected));
    el.append(make('small','#'+String(i.id).padStart(3,'0')+' · '+i.service,'mark'),make('strong',i.title),make('small',fmt(i.created)));return el;
  }));
  if(!state.incidents.length)empty(list,'No incidents yet.');
}
function pill(value){return make('span',value,'pill '+value)}
function renderProposal(p){
  const c=make('article',undefined,'proposal');
  const top=make('div',undefined,'proposal-top');top.append(make('span','PLAN #'+String(p.id).padStart(3,'0'),'eyebrow'),pill(p.state));c.append(top);
  const mode=p.mode==='llm-summary-unverified'?'LLM draft · verify against cited evidence':p.mode==='offline-provider-fallback'?'Provider unavailable · offline fallback':'Offline deterministic · no LLM called';
  c.append(make('p',mode,'subtle'),make('p',p.diagnosis));
  const row=make('div',undefined,'step-row');
  row.append(make('span','01 Retrieve','done'),make('span',p.state==='abstained'?'02 Abstain':'02 Propose', 'done'));
  if(p.state!=='abstained'){
    row.append(make('span','03 Human approval',p.state==='pending'?'current':p.state==='rejected'?'':'done'));
    row.append(make('span','04 Sandbox run',p.state==='approved'?'current':p.state==='executed'?'done':''));
  }
  c.append(row);
  c.append(make('h3','Evidence snapshots'));
  if(!p.evidence.length)c.append(make('p','No usable citations.','subtle'));
  for(const e of p.evidence){
    const ev=make('div',undefined,'evidence');
    ev.append(make('strong','DOC-'+e.id+' / '+e.title),make('p',e.body),make('p','BM25 '+e.score+' · '+e.matched.join(', '),'subtle'));c.append(ev);
  }
  if(p.action)c.append(make('div','ALLOWLISTED / '+(labels[p.action]??p.action),'action-card'));
  const controls=make('div',undefined,'controls');
  const allowed=state.user?.role==='approver';
  if(p.state==='pending'){
    if(allowed){
      controls.append(button('Approve simulated action',async()=>{await post('/api/proposals/'+p.id+'/decision',{accept:true});message('Approval recorded. Sandbox action not yet executed.');await renderDetail();await renderAudit()},'primary'));
      controls.append(button('Reject',async()=>{await post('/api/proposals/'+p.id+'/decision',{accept:false});message('Proposal rejected.');await renderDetail();await renderAudit()}));
    }else controls.append(make('span','Switch to an approver identity to decide.','subtle'));
  }
  if(p.state==='approved'&&allowed)controls.append(button('Execute sandbox diagnostic',async()=>{await post('/api/proposals/'+p.id+'/execute');message('Simulated diagnostic recorded. No external system changed.');await renderDetail();await renderAudit()},'primary'));
  if(p.decided_by)c.append(make('p','Decision by '+p.decided_by,'subtle'));
  if(p.result)c.append(make('pre',JSON.stringify(p.result,null,2),'code'));
  c.append(controls);
  return c;
}
async function renderDetail(){
  const id=state.selected,generation=state.generation,detail=$('incident-detail'),incident=state.incidents.find(i=>i.id===id);
  if(!incident){empty(detail,'Create or select an incident to begin.');return}
  const proposals=await api('/api/incidents/'+id+'/proposals');
  if(state.selected!==id||state.generation!==generation)return;
  const head=make('div',undefined,'detail-head');head.append(make('span','INCIDENT #'+String(id).padStart(3,'0')+' / '+incident.service,'eyebrow'),make('h2',incident.title),make('p',incident.symptoms,'subtle'));
  const title=make('div',undefined,'section-head');title.append(make('h3','Diagnosis & approval'),button('Run triage',async()=>{message('Retrieving tenant evidence…');await post('/api/incidents/'+id+'/triage');message('Triage complete. Check evidence and proposed action.');await renderDetail();await renderAudit()},'primary'));
  detail.replaceChildren(head,title,...proposals.map(renderProposal));
  if(!proposals.length)detail.append(make('p','No diagnosis yet. Run triage to retrieve relevant runbooks.','subtle'));
}
function renderDocs(){
  const el=$('docs');el.replaceChildren(...state.docs.map(d=>{
    const card=make('article',undefined,'document');card.append(make('h3','DOC-'+d.id+' / '+d.title),pill(d.quarantined?'quarantined':d.hint?'trusted fixture':'untrusted note'),make('p',d.body));return card;
  }));if(!state.docs.length)empty(el,'No documents.');
}
async function renderAudit(){
  const generation=state.generation,events=await api('/api/audit');
  if(state.generation!==generation)return;
  const el=$('audit-list');el.replaceChildren(...events.map(e=>{
    const card=make('article',undefined,'event');card.append(make('h3',e.event+' · '+e.entity),make('small',e.actor+' / '+fmt(e.created)),make('pre',JSON.stringify(e.details,null,2),'code'));return card;
  }));
  if(!events.length)empty(el,'No audit events. Create or triage an incident to begin.');
}
function resetIdentity(){
  state.generation++;state.user=null;state.incidents=[];state.docs=[];state.selected=null;
  $('whoami').textContent='Not connected';stats();
  empty($('incident-list'),'Connect to a workspace.');empty($('incident-detail'),'Connect to a workspace.');empty($('docs'),'Connect to a workspace.');empty($('audit-list'),'Connect to a workspace.');
}
$('identity').addEventListener('change',async e=>{
  resetIdentity();message('');
  $('token-form').hidden=e.target.value!=='custom';
  if(e.target.value==='custom'){state.token='';return}
  state.token=e.target.value;try{await refresh(true)}catch(err){message(err.message,true)}
});
$('token-form').addEventListener('submit',async e=>{e.preventDefault();resetIdentity();state.token=$('token').value;$('token').value='';try{await refresh(true);message('Connected.')}catch(err){message(err.message,true)}});
for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>{
  document.querySelectorAll('[data-tab]').forEach(i=>{i.classList.toggle('active',i===b);i.setAttribute('aria-current',i===b?'page':'false')});
  document.querySelectorAll('.pane').forEach(p=>p.hidden=p.id!==b.dataset.tab);
  $('page-title').textContent=b.querySelector('span').textContent;
});
$('create-toggle').addEventListener('click',()=>{const f=$('incident-form');f.hidden=!f.hidden;$('create-toggle').setAttribute('aria-expanded',String(!f.hidden));if(!f.hidden)$('title').focus()});
$('incident-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{
  const i=await post('/api/incidents',{title:$('title').value,service:$('service').value,symptoms:$('symptoms').value});
  state.selected=i.id;e.target.reset();e.target.hidden=true;$('create-toggle').setAttribute('aria-expanded','false');await refresh();message('Incident created.');
}catch(err){message(err.message,true)}finally{b.disabled=false}});
$('doc-form').addEventListener('submit',async e=>{e.preventDefault();const b=e.submitter;b.disabled=true;try{
  const d=await post('/api/docs',{title:$('doc-title').value,body:$('doc-body').value});e.target.reset();await refresh();message(d.quarantined?'Document quarantined: instruction-override language detected.':'Tenant note added; untrusted for action authorization.');
}catch(err){message(err.message,true)}finally{b.disabled=false}});
$('refresh-audit').addEventListener('click',()=>renderAudit().catch(e=>message(e.message,true)));
refresh(true).catch(e=>message(e.message,true));
