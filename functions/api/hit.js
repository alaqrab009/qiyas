// عدّاد الزيارات: يخزن العدد في قاعدة D1 داخل حسابك
const json=(o,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});

async function totals(db){
  const rows=await db.prepare("SELECT name,value FROM counters WHERE name IN ('visits','visitors')").all();
  const m={visits:0,visitors:0};
  for(const r of rows.results)m[r.name]=r.value;
  return m;
}
async function ensure(db){
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL DEFAULT 0)"),
    db.prepare("INSERT OR IGNORE INTO counters(name,value) VALUES ('visits',0),('visitors',0)")
  ]);
}
// حد يومي لكل عنوان إنترنت حتى لا يرفع شخص واحد العدّاد بطلبات متكررة. تُحذف سجلات الأيام السابقة
const LIMIT={visits:50,visitors:10};
async function allowed(db,request,name){
  const day=new Date().toISOString().slice(0,10);
  const ip=request.headers.get('cf-connecting-ip')||'unknown';
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(day+'|'+name+'|'+ip));
  const key=[...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, day TEXT NOT NULL, n INTEGER NOT NULL)"),
    db.prepare("DELETE FROM limits WHERE day<>?1").bind(day)
  ]);
  const r=await db.prepare("INSERT INTO limits(key,day,n) VALUES (?1,?2,1) ON CONFLICT(key) DO UPDATE SET n=n+1 RETURNING n").bind(key,day).all();
  return r.results[0].n<=LIMIT[name];
}
export async function onRequestGet({env}){
  try{await ensure(env.DB);return json(await totals(env.DB))}
  catch{return json({error:'unavailable'},500)}
}
export async function onRequestPost({request,env}){
  try{
    await ensure(env.DB);
    let body={};try{body=await request.json()}catch{}
    const stmts=[];
    if(body.visit===true&&await allowed(env.DB,request,'visits'))stmts.push(env.DB.prepare("UPDATE counters SET value=value+1 WHERE name='visits'"));
    if(body.visitor===true&&await allowed(env.DB,request,'visitors'))stmts.push(env.DB.prepare("UPDATE counters SET value=value+1 WHERE name='visitors'"));
    if(stmts.length)await env.DB.batch(stmts);
    return json(await totals(env.DB));
  }catch{return json({error:'unavailable'},500)}
}
