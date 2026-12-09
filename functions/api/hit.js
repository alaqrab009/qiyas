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
export async function onRequestGet({env}){
  try{await ensure(env.DB);return json(await totals(env.DB))}
  catch{return json({error:'unavailable'},500)}
}
export async function onRequestPost({request,env}){
  try{
    await ensure(env.DB);
    let body={};try{body=await request.json()}catch{}
    const stmts=[];
    if(body.visit===true)stmts.push(env.DB.prepare("UPDATE counters SET value=value+1 WHERE name='visits'"));
    if(body.visitor===true)stmts.push(env.DB.prepare("UPDATE counters SET value=value+1 WHERE name='visitors'"));
    if(stmts.length)await env.DB.batch(stmts);
    return json(await totals(env.DB));
  }catch{return json({error:'unavailable'},500)}
}
