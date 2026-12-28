// An employee changes their own login email from the app's Profile. A 6-digit code is sent to the new address;
// once it is entered, the Firebase login and the employee record change together and every session ends.
const crypto=require('node:crypto');
const {createLoginEmailSync}=require('./employeeLoginEmail');
const normal=value=>String(value??'').trim().toLowerCase();
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const VALID=/^[a-z0-9][a-z0-9._+-]*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;
const same=(a,b)=>crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));

function createProfileLoginEmail({employees,profiles,directory,endSessions,sendCode,sendNotice,now=Date.now}){
 const db=employees.db;
 // Same limits as the emailed sign-in code: 10 minutes, single use, 5 wrong entries, one send per 2 minutes and 5 per hour.
 db.exec(`CREATE TABLE IF NOT EXISTS profile_login_email_codes(uid TEXT PRIMARY KEY,employee_id TEXT NOT NULL,old_email TEXT NOT NULL,new_email TEXT NOT NULL,code_hash TEXT NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS profile_login_email_sends(uid TEXT NOT NULL,at INTEGER NOT NULL)`);
 const hash=(uid,email,code)=>crypto.createHash('sha256').update(uid+':'+email+':'+code).digest('hex');
 // The address arrives as a verified one, so the next sign-in doesn't ask to verify it again.
 const verified={get:uid=>directory.get(uid),getByEmail:email=>directory.getByEmail(email),async setEmail(uid,email){await directory.setEmail(uid,email);await directory.setEmailVerified(uid);}};
 const change=createLoginEmailSync({store:employees,directory:verified,allowed:()=>true,save(req,email){
  const {id}=req.body,data=employees.get(),row=data.employees.find(person=>person.id===id),old=normal(row.loginId);
  const next={...row,loginId:email,username:normal(row.username)===old?email:row.username,email:normal(row.email)===old?email:row.email};
  employees.save({revision:data.revision,employees:data.employees.map(person=>person.id===id?next:person)},{email:req.employeeAdmin.email},{editableLoginIds:new Set([id]),editableUsernames:new Set([id])});
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='account_login_exceptions'").get())db.prepare('UPDATE account_login_exceptions SET email=? WHERE uid=? AND employee_id=? AND lower(email)=?').run(email,req.uid,id,old);
  return {};
 }});
 function person(user){
  if(user.previewEmployeeId)fail('Employee view is read-only.',403);
  // A visitor signed in through another site has not signed in here with this login.
  if(!['password','passkey'].includes(user.provider))fail('Sign in to HAS-Station with your email and password first.',403);
  const row=profiles.linked(user),protectedEmails=require('./employees').ADMIN_EMAILS;
  if(!row)fail('Link your employee account first.',403);
  if(protectedEmails.has(normal(user.email))||protectedEmails.has(normal(row.loginId)))fail('Owner and administrator login emails cannot be changed here.',403);
  if(!normal(row.loginId)||normal(row.loginId)!==normal(user.email))fail('Your login email needs an administrator to change it.',409);
  return row;
 }
 async function check(row,user,email){
  if(email.length>254||!VALID.test(email))fail('Enter a valid email address.');
  if(email===normal(row.loginId))fail('This is already your login email.');
  // Addresses of this domain sign in as an outside account, without the employee pages.
  if(email.endsWith('@mu.com')||require('./employees').ADMIN_EMAILS.has(email))fail('This email address cannot be used as a login email.');
  const taken='This email address is already used by another account.';
  if((employees.getAll?.()||employees.get()).employees.some(other=>other.id!==row.id&&other.mergedInto!==row.id&&[other.loginId,other.username,other.email,other.companyEmail].some(value=>normal(value)===email)))fail(taken,409);
  const remote=await directory.getByEmail(email);
  if(remote&&remote.uid!==user.uid)fail(taken,409);
 }
 async function start(user,body){
  const row=person(user),email=normal(body?.email);
  await check(row,user,email);
  const at=now();
  db.prepare('DELETE FROM profile_login_email_sends WHERE at<=?').run(at-3600000);
  const sends=db.prepare('SELECT at FROM profile_login_email_sends WHERE uid=? ORDER BY at DESC').all(user.uid);
  if(sends.length&&sends[0].at>at-120000)fail('A code was just sent. Wait 2 minutes before requesting another.',429);
  if(sends.length>=5)fail('Too many codes requested. Try again in an hour.',429);
  const code=String(crypto.randomInt(0,1000000)).padStart(6,'0'),expires=at+600000;
  db.transaction(()=>{
   db.prepare('INSERT INTO profile_login_email_sends VALUES(?,?)').run(user.uid,at);
   db.prepare('INSERT OR REPLACE INTO profile_login_email_codes VALUES(?,?,?,?,?,?,0)').run(user.uid,row.id,normal(row.loginId),email,hash(user.uid,email,code),expires);
  })();
  try{await sendCode(email,code);}
  catch{
   // Nothing arrived, so the person may ask again at once.
   db.prepare('DELETE FROM profile_login_email_codes WHERE uid=?').run(user.uid);db.prepare('DELETE FROM profile_login_email_sends WHERE uid=? AND at=?').run(user.uid,at);
   fail('Unable to send the code right now. Try again in a minute.',503);
  }
  return {sent:true,expires};
 }
 async function verify(user,body){
  const row=person(user),pending=db.prepare('SELECT * FROM profile_login_email_codes WHERE uid=?').get(user.uid);
  if(!pending||pending.expires<=now()||pending.employee_id!==row.id||pending.old_email!==normal(row.loginId))fail('This code expired. Request a new code.');
  if(!same(hash(user.uid,pending.new_email,String(body?.code??'').replace(/\D/g,'').slice(0,6)),pending.code_hash)){
   const last=pending.attempts>=4;
   if(last)db.prepare('DELETE FROM profile_login_email_codes WHERE uid=?').run(user.uid);else db.prepare('UPDATE profile_login_email_codes SET attempts=attempts+1 WHERE uid=?').run(user.uid);
   fail(last?'Too many incorrect codes. Request a new code.':'Incorrect code. Check the latest email and try again.');
  }
  // Taken before the change, so the same code cannot run it twice.
  if(!db.prepare('DELETE FROM profile_login_email_codes WHERE uid=? AND code_hash=?').run(user.uid,pending.code_hash).changes)fail('This code expired. Request a new code.');
  await check(row,user,pending.new_email);
  await change({uid:user.uid,employeeAdmin:{email:pending.old_email},body:{id:row.id,changes:{username:pending.new_email}}});
  // The change stands from here on: a failure below must not read as a failed change.
  try{await endSessions(user.uid,pending.old_email);}catch(error){console.error('Login email changed, but ending sessions failed:',error.message);}
  try{await sendNotice(pending.old_email,pending.new_email);}catch(error){console.error('Login email change notice was not sent:',error.message);}
  return {changed:true,email:pending.new_email};
 }
 return {start,verify};
}
function registerProfileLoginEmail(app,{rateLimit,onChange=()=>{},...options}){
 const service=createProfileLoginEmail(options),limit=rateLimit({windowMs:60000,limit:30,standardHeaders:true,legacyHeaders:false});
 // /profile-api has already identified the person (employeeProfiles.js).
 const handler=fn=>async(req,res)=>{try{res.json(await fn(req));}catch(error){res.status(error.status||500).json({error:error.status?error.message:'Unable to change the login email right now. Please try again.'});}};
 app.post('/profile-api/login-email/code',limit,handler(req=>service.start(req.profileUser,req.body)));
 app.post('/profile-api/login-email/verify',limit,handler(async req=>{const result=await service.verify(req.profileUser,req.body);onChange();return result;}));
 return service;
}
module.exports={createProfileLoginEmail,registerProfileLoginEmail};
