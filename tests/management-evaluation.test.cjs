const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const Module = require('node:module')
const ts = require('typescript')
function load(relative, mocks = {}) {
  const file = path.resolve(relative), m = new Module(file, module)
  m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file))
  const original = m.require.bind(m)
  m.require = name => Object.hasOwn(mocks, name) ? mocks[name] : original(name)
  m._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, file)
  return m.exports
}
const model = load('src/lib/management-evaluation/model.ts')
const { calculate, template, emptyResponse, newVisit, validateVisit } = model
const answer = (value, patch = {}) => ({ ...emptyResponse(), answer: value, ...patch })
const all = (key, value) => Object.fromEntries(template(key).pillars.flatMap(p => p.items.map(i => [i.id, answer(value)])))
test('workbook has exact item counts, weights and separate support format', () => {
  for (const [key, count, pillars] of [['restaurant', 120, 14], ['support', 92, 10]]) {
    const t = template(key); assert.equal(t.pillars.length, pillars)
    assert.equal(t.pillars.flatMap(p => p.items).length, count)
    assert.ok(Math.abs(t.pillars.reduce((n, p) => n + p.weight, 0) - 1) < 1e-10)
  }
  assert.equal(template('support').pillars[0].name, 'Cozinha de produção')
  assert.equal(template('support').pillars[0].weight, .18)
})
test('empty and NV never become a zero score or a completed evaluation', () => {
  for (const responses of [{}, all('restaurant','NV')]) {
    const r = calculate('restaurant', responses); assert.equal(r.score, null); assert.equal(r.coverage, 0); assert.equal(r.classification,'AVALIAÇÃO INSUFICIENTE')
  }
})
test('C / PC / NC award 2 / 1 / 0, full coverage; all NA has no score', () => {
  for (const key of ['restaurant','support']) {
    for (const [value, score] of [['C',1],['PC',.5],['NC',0]]) { const r=calculate(key,all(key,value));assert.ok(Math.abs(r.score-score)<1e-10);assert.equal(r.coverage,1) }
    assert.equal(calculate(key,all(key,'NA')).score,null)
    assert.equal(calculate(key,all(key,'NA')).applicable,0)
  }
})
test('weighted pillars are not an arithmetic average of criteria', () => {
  const r=calculate('restaurant',{'01.01':answer('C'),'13.01':answer('NC')})
  assert.ok(Math.abs(r.score-.02/.17)<1e-10)
})
test('unverified pillars excluded from score; NA excluded from coverage', () => {
  const responses=all('support','NA');responses['01.01']=answer('C');responses['01.02']=answer('NV')
  const r=calculate('support',responses);assert.equal(r.score,1);assert.equal(r.coverage,.5);assert.equal(r.classification,'AVALIAÇÃO INSUFICIENTE')
})
test('70% coverage minimum and score thresholds', () => {
  const cases=[['C', 'EXCELENTE'],['PC','CRÍTICO']]
  for (const [value,classification] of cases) assert.equal(calculate('support',all('support',value)).classification,classification)
  const responses=all('support','NA')
  const ids=template('support').pillars[0].items.map(i=>i.id)
  ids.forEach((id,i)=>responses[id]=answer(i<7?'C':'NV'))
  assert.equal(calculate('support',responses).classification,'EXCELENTE')
  responses[ids[6]]=answer('NV');assert.equal(calculate('support',responses).classification,'AVALIAÇÃO INSUFICIENTE')
  for(const [points,expected] of [[18,'EXCELENTE'],[15,'BOM'],[12,'ATENÇÃO'],[11,'CRÍTICO']]) {
    let left=points;ids.forEach(id=>{const p=Math.min(2,left);left-=p;responses[id]=answer(p===2?'C':p===1?'PC':'NC')})
    assert.equal(calculate('support',responses).classification,expected)
  }
})
test('events excluded from overall score and coverage but count critical and pending', () => {
  const responses=all('restaurant','C')
  for(const i of template('restaurant').pillars.at(-1).items) responses[i.id]=answer('NC')
  let r=calculate('restaurant',responses);assert.equal(r.score,1);assert.equal(r.coverage,1);assert.equal(r.eventScore,0);assert.equal(r.pending,14)
  responses['14.01'].critical=true;r=calculate('restaurant',responses);assert.equal(r.classification,'CRÍTICO');assert.equal(r.critical,1)
})
test('critical overrides missing coverage, including NA, as in workbook', () => {
  const r=calculate('support',{'01.01':answer('NA',{critical:true})});assert.equal(r.classification,'CRÍTICO')
})
test('only open PC / NC count as pending; completed actions do not change score', () => {
  const r=calculate('support',{'01.01':answer('PC'), '01.02':answer('NC',{status:'Concluído'}), '01.03':answer('PC',{status:'Reincidente'})})
  assert.equal(r.pending,2);assert.equal(r.score,1/3)
})
test('payload validation accepts source fields, rejects invalid dates, statuses, IDs and types', () => {
  const data=newVisit('2026-12-03'); data.responses['01.01']=answer('PC',{evidence:'Falta evidência',area:'Operação',status:'Em andamento'})
  assert.deepEqual(validateVisit(data,'support'),data)
  for(const patch of [{date:'2026-02-30'},{time:'25:01'},{modality:'unknown'},{strengths:[]},{responses:{'14.01':answer('C')}},{responses:{'01.01':answer('BAD')}},{responses:{'01.01':answer('C',{critical:'Sim'})}},{responses:{'01.01':answer('NC',{status:'fake'})}}]) assert.throws(()=>validateVisit({...data,...patch},'support'))
})
function fakeDb(results) {
  const calls=[]
  const db={schema(){return this},from(table){const call={table};calls.push(call);const q={};for(const key of ['select','eq','in','insert','update'])q[key]=(...args)=>{call[key]=args;return q};for(const key of ['single','maybeSingle'])q[key]=async()=>results.shift();return q}}
  return {db,calls}
}
function route(relative, access) {
  return load(relative,{'next/server':{NextResponse:{json:(body,init)=>({body,status:init?.status??200})}},'@/lib/management-evaluation/server':{evaluationAccess:async()=>access,canReadSite:(a,s)=>a.canWrite||a.unitId===s.unit_id},'@/lib/management-evaluation/model':model})
}
const id='00000000-0000-4000-8000-000000000001'
const request=(body,origin='https://mise.test')=>new Request('https://mise.test/api/avaliacao-gestao',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)})
const accessBase={canWrite:true,session:{employeeId:'author',employeeName:'Fiscal'}}
const site={id:'support',template_key:'support',unit_id:null}
const current={id,site_id:site.id,visitor_id:'author',template_key:'support',template_version:model.VERSION,status:'draft',version:1}
const patchPath='src/app/api/avaliacao-gestao/[id]/route.ts'
test('API blocks unauthenticated, manager writes and cross-origin writes before database access',async()=>{
  const p='src/app/api/avaliacao-gestao/route.ts'
  assert.equal((await route(p,null).POST(request({}))).status,401)
  assert.equal((await route(p,{...accessBase,canWrite:false}).POST(request({}))).status,403)
  assert.equal((await route(p,accessBase).POST(request({},'https://evil.test'))).status,403)
})
test('API creates visit with authenticated author and server-computed summary',async()=>{
  const fake=fakeDb([{data:site},{data:{...current,version:1}}])
  const data=newVisit('2026-12-03');data.responses['01.01']=answer('PC')
  const r=await route('src/app/api/avaliacao-gestao/route.ts',{...accessBase,db:fake.db}).POST(request({id,siteId:'support',data,visitor_id:'impostor',summary:{score:1}}))
  assert.equal(r.status,201);const inserted=fake.calls[1].insert[0];assert.equal(inserted.visitor_id,'author');assert.equal(inserted.summary.score,.5)
})
test('duplicate retry returns original authored visit without overwriting',async()=>{
 const fake=fakeDb([{data:site},{error:{code:'23505'}},{data:current}]);const r=await route('src/app/api/avaliacao-gestao/route.ts',{...accessBase,db:fake.db}).POST(request({id,siteId:'support',data:newVisit('2026-12-03')}));assert.equal(r.status,200);assert.equal(r.body.visit.id,id)
})
test('PATCH rejects another author, completed visit and stale version',async()=>{
 for(const [patch,status] of [[{visitor_id:'other'},403],[{status:'completed'},409],[{version:2},409],[{template_version:'obsolete'},409]]) {
  const fake=fakeDb([{data:{...current,...patch}},{data:site}])
  const r=await route(patchPath,{...accessBase,db:fake.db}).PATCH(request({version:1,status:'draft',data:newVisit('2026-12-03')}),{params:Promise.resolve({id})})
  assert.equal(r.status,status);assert.equal(fake.calls.length,2)
 }
})
test('cannot complete a completely unverified visit',async()=>{
 const fake=fakeDb([{data:current},{data:site}]);const r=await route(patchPath,{...accessBase,db:fake.db}).PATCH(request({version:1,status:'completed',data:newVisit('2026-12-03')}),{params:Promise.resolve({id})});assert.equal(r.status,400)
})
test('PATCH handles concurrent update with 409 rather than falsely reporting a save',async()=>{
 const fake=fakeDb([{data:current},{data:site},{data:null}]);const r=await route(patchPath,{...accessBase,db:fake.db}).PATCH(request({version:1,status:'draft',data:newVisit('2026-12-03')}),{params:Promise.resolve({id})});assert.equal(r.status,409)
})
test('conclusion saves computed classification, timestamp and next version',async()=>{
 const fake=fakeDb([{data:current},{data:site},{data:{...current,status:'completed',version:2}}]);const data=newVisit('2026-12-03');data.responses=all('support','C')
 const r=await route(patchPath,{...accessBase,db:fake.db}).PATCH(request({version:1,status:'completed',data}),{params:Promise.resolve({id})});assert.equal(r.status,200);const update=fake.calls[2].update[0];assert.equal(update.summary.classification,'EXCELENTE');assert.equal(update.version,2);assert.ok(update.completed_at)
})
test('scope excludes unrelated units and unassigned support site for managers',async()=>{
 const server=load('src/lib/management-evaluation/server.ts',{'server-only':{},'@/lib/session':{getMiseSession:async()=>null},'@/lib/supabase/server':{createServiceClient:()=>null}})
 assert.equal(server.canReadSite({canWrite:false,unitId:'a'},{unit_id:'a'}),true)
 assert.equal(server.canReadSite({canWrite:false,unitId:'a'},{unit_id:'b'}),false)
 assert.equal(server.canReadSite({canWrite:false,unitId:null},{unit_id:null}),false)
 assert.equal(server.canReadSite({canWrite:true,unitId:null},{unit_id:null}),true)
})
test('revoked employee access and kitchen roles cannot load evaluation data',async()=>{
 for(const [session,employee] of [[null,null],[{role:'cozinheiro'},null],[{role:'admin',employeeId:'x'},{ativo:false,mise_ativo:true}],[{role:'admin',employeeId:'x'},{ativo:true,mise_ativo:false}]]) {
  const fake=fakeDb([{data:employee}]);const server=load('src/lib/management-evaluation/server.ts',{'server-only':{},'@/lib/session':{getMiseSession:async()=>session},'@/lib/supabase/server':{createServiceClient:()=>fake.db}})
  assert.equal(await server.evaluationAccess(),null)
 }
})
