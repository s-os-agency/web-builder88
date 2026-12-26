import assert from "node:assert/strict";
import crypto from "node:crypto";
// Existing disposable Builder88 preview branch only. No production credentials.
const auth="https://ep-super-fire-bdjw7dl7.neonauth.c-8.us-east-2.aws.neon.tech/builder88/auth";
const api="https://ep-super-fire-bdjw7dl7.apirest.c-8.us-east-2.aws.neon.tech/builder88/rest/v1";
const origin="http://localhost:3000";
async function newTestSession() {
  const email="builder88-preview-"+crypto.randomUUID()+"@example.test";
  const password=crypto.randomUUID()+"A4!";
  const signup=await fetch(auth+"/sign-up/email",{method:"POST",headers:{"Content-Type":"application/json",Origin:origin},body:JSON.stringify({email,password,name:"Builder88 migration acceptance",callbackURL:origin})});
  assert.ok(signup.ok,"Preview signup HTTP "+signup.status);
  const cookie=signup.headers.getSetCookie().map(v=>v.split(";")[0]).join("; ");
  assert.ok(cookie,"No session cookie");
  const session=await fetch(auth+"/get-session",{headers:{Cookie:cookie,Origin:origin}});
  assert.ok(session.ok,"Preview session HTTP "+session.status);
  const token=session.headers.get("set-auth-jwt");
  assert.ok(token,"Missing preview JWT");
  const claims=JSON.parse(Buffer.from(token.split(".")[1],"base64url").toString("utf8"));
  assert.equal(claims.role,"authenticated");
  assert.ok(claims.sub);
  return token;
}
async function call(token,pathname,method="GET",body) {
  const response=await fetch(api+pathname,{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json","Accept-Profile":"public","Content-Profile":"public",Prefer:"return=representation"},...(body===undefined?{}:{body:JSON.stringify(body)})});
  let payload;try{payload=await response.json()}catch{payload=null}
  if(!response.ok)console.log(JSON.stringify({stage:pathname.split("?")[0],status:response.status,code:payload?.code??null,message:String(payload?.message??"").slice(0,200)}));
  assert.ok(response.ok,method+" "+pathname.split("?")[0]+" HTTP "+response.status);
  return payload;
}
const owner=await newTestSession(),other=await newTestSession();
const name="Preview acceptance "+crypto.randomUUID(),html="<main>Neon preview acceptance</main>";
const rows=await call(owner,"/projects?select=id,name,html","POST",{name,html,visibility:"private"});
const id=rows?.[0]?.id;
assert.ok(id,"Project insert missing id");assert.equal(rows[0].name,name);
const stored=await call(owner,"/projects?select=id,name,html&id=eq."+id);
assert.equal(stored?.[0]?.html,html);
const hidden=await call(other,"/projects?select=id&id=eq."+id);
assert.deepEqual(hidden,[],"Other user must not see private project");
const versions=await call(owner,"/project_versions?select=id,project_id","POST",{project_id:id,html,prompt:"preview acceptance"});
assert.equal(versions?.[0]?.project_id,id);
console.log(JSON.stringify({verified:"Builder88 Neon preview authentication, project persistence, version creation and owner isolation",project_id:id,scope:"preview only"}));
