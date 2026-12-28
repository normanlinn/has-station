const crypto=require('node:crypto');
const template=require('./emailTemplate');
// Hallmark mailboxes are protected by Mimecast, whose link isolation does not open on phones.
// Their account setup emails carry a setup code typed at www.has-station.com/setup instead of a link.
const CODE_DOMAINS=['hallmark-aviation.com'];
const DAY=86400000,ALPHABET='ABCDEFGHJKMNPQRSTUVWXYZ23456789',VALID_MS=14*DAY,REMOVE_AFTER=14*DAY,MIN_MS=2*DAY;
const normal=value=>String(value||'').trim().toLowerCase();
const clean=value=>String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
// The code alone identifies the account (31^8 combinations; guessing is limited per IP by the API).
const digest=code=>crypto.createHash('sha256').update('has-setup:'+clean(code)).digest('hex');
const usesSetupCode=email=>CODE_DOMAINS.includes(normal(email).split('@').pop());
let db;
function use(database){
 db=database;
 db.exec('CREATE TABLE IF NOT EXISTS account_setup_codes(email TEXT PRIMARY KEY,code_hash TEXT NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL);CREATE UNIQUE INDEX IF NOT EXISTS account_setup_code_hash ON account_setup_codes(code_hash)');
}
const ready=()=>{if(!db)throw Error('Setup codes are unavailable.');};
// A new code replaces any earlier one for the same email. Unverified logins are removed 14 days after
// they were created, so a code never claims to outlive its account (but always gives at least 2 days).
function issue(email,{now=Date.now(),accountCreated}={}){
 ready();
 const extension=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='account_cleanup_extensions'").get()&&db.prepare('SELECT start FROM account_cleanup_extensions WHERE lower(email)=?').get(normal(email))?.start;
 const created=Math.max(Date.parse(accountCreated??'')||0,extension||0)||NaN;
 const expires=Number.isFinite(created)?Math.max(now+MIN_MS,Math.min(now+VALID_MS,created+REMOVE_AFTER)):now+VALID_MS;
 db.prepare('DELETE FROM account_setup_codes WHERE expires<?').run(now-30*DAY);
 for(;;){
  const code=Array.from({length:8},()=>ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
  if(db.prepare('SELECT 1 FROM account_setup_codes WHERE code_hash=? AND email<>?').get(digest(code),normal(email)))continue;
  db.prepare('INSERT OR REPLACE INTO account_setup_codes(email,code_hash,expires,attempts,created_at) VALUES(?,?,?,0,?)').run(normal(email),digest(code),expires,new Date(now).toISOString());
  return code.slice(0,4)+'-'+code.slice(4);
 }
}
const expiresAt=email=>{ready();return db.prepare('SELECT expires FROM account_setup_codes WHERE email=?').get(normal(email))?.expires??null;};
// Returns the account email for a valid, unexpired code.
function find(code,now=Date.now()){
 ready();
 if(clean(code).length!==8)return null;
 const row=db.prepare('SELECT email,expires FROM account_setup_codes WHERE code_hash=?').get(digest(code));
 return row&&row.expires>=now?row.email:null;
}
const longDate=ms=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',weekday:'long',month:'long',day:'numeric',year:'numeric'}).format(new Date(ms));
// The Welcome Email once the iPhone app is out: the same code works in the app and on the website.
// No App Store link either: the reader searches for the app, so the gateway has nothing to block.
function renderAppSetupEmail({name,email,station,account,code,expires,title,category,lead,footer}){
 const {heading}=require('./welcomeApp'),greeting='Hi '+(name||'there')+',';
 const until=Number.isFinite(expires)?'The code works until '+longDate(expires)+'.':'The code works for 14 days.';
 const details=`Login email: ${email}${station?`\nStation: ${station}${account?' / '+account:''}`:''}`;
 const iphone='iPhone: set up in the app',other='Android phone or computer: use the website';
 const appSteps='1. Open the App Store on your iPhone, search for **Has Station** and install the app.\n2. Open the app and tap **Enter setup code** at the bottom of the sign-in page.\n3. Type the setup code from this email and tap **Continue**.\n4. Choose your password and tap **Save password**.\n5. Sign in with your login email and new password, then tap **Set up Face ID on this iPhone**.';
 const webSteps='There is no Android app yet. On an Android phone, please keep using the website:\n\n1. Type __SETUP_ADDRESS__ into Safari, Chrome or any other browser.\n2. Enter the setup code from this email and choose your password.\n3. Type __LOGIN_ADDRESS__ in your browser to login.';
 const note=`Please type the address rather than tapping it: your company's email security can block links on phones. ${until} If it expires, use Can't Login? on the sign-in page.`;
 const intro='Welcome to HAS-Station. Use the setup code below to set up your account.';
 const text=[greeting,lead,details,'Setup code: '+code,iphone.toUpperCase()+'\n'+appSteps.replaceAll('**',''),other.toUpperCase()+'\n'+webSteps.replace('__SETUP_ADDRESS__','www\u200b.has-station\u200b.com/\u200bsetup').replace('__LOGIN_ADDRESS__','www\u200b.has-station\u200b.com'),note].join('\n\n');
 const html=template.render({category,title,greeting,intro,text:['__DETAILS__','__SETUP_CODE__','__IPHONE__',appSteps,'__OTHER__',webSteps,note].join('\n\n'),...(footer?{footer}:{})})
  .replace(/<p[^>]*>__SETUP_CODE__<\/p>/,()=>codeBox(code)).replace(/<p[^>]*>__IPHONE__<\/p>/,()=>heading(iphone)).replace(/<p[^>]*>__OTHER__<\/p>/,()=>heading(other))
  .replace(/\*\*([^*<]+)\*\*/g,'<strong style="color:#103660">$1</strong>')
  .replace('__SETUP_ADDRESS__',typed('www&#8203;.has-station&#8203;.com/&#8203;setup')).replace('__LOGIN_ADDRESS__',typed('www&#8203;.has-station&#8203;.com')).replace('__DETAILS__',()=>template.esc(details)).replace('<br>Do not reply to this email.','');
 return {text,html};
}
const typed=address=>'<span dir="ltr" style="color:#ea580c !important;font-weight:bold;text-decoration:none !important">'+address+'</span>';
const codeBox=code=>'<table role="presentation" cellspacing="0" style="margin:6px 0 22px;border:1px solid #cfe0f7;border-radius:14px;background:#f3f8ff"><tr><td style="padding:16px 24px"><div style="color:#6b84a6;font-size:11px;font-weight:bold;letter-spacing:1.5px">SETUP CODE</div><div style="margin-top:6px;color:#103660;font:bold 30px/1.2 Consolas,Menlo,monospace;letter-spacing:4px">'+template.esc(code)+'</div></td></tr></table>';
// No clickable links: the reader types the address, so the email security gateway never handles it.
function renderSetupCodeEmail({name,email,station,account,code,expires,title='Your account is ready',category='HAS-STATION / WELCOME',intro='Welcome to HAS-Station. Set up your account in three steps with the code below.',lead='Your HAS-Station account is ready.',footer,app=false}){
 if(app)return renderAppSetupEmail({name,email,station,account,code,expires,title,category,lead,footer});
 const where=station?`\nStation: ${station}${account?' / '+account:''}`:'';
 const until=Number.isFinite(expires)?'The code works until '+longDate(expires)+'.':'The code works for 14 days.';
 const body=`Login email: ${email}${where}\n\n1. Type www.has-station.com/setup into Safari, Chrome or any other browser.\n2. Enter the setup code below and choose your password.\n3. Type __LOGIN_ADDRESS__ in your browser to login\n\n__SETUP_CODE__\n\nPlease type the address rather than tapping it: your company's email security can block links on phones. ${until} If it expires, use Can't Login? on the sign-in page.`;
 // Invisible separators prevent mail clients from turning the typed address into a link.
 const typedAddress='www\u200b.has-station\u200b.com/\u200bsetup';
 const text=`Hi ${name||'there'},\n\n${lead}\n\n${body.replace('__SETUP_CODE__','Setup code: '+code).replace('www.has-station.com/setup',typedAddress).replace('__LOGIN_ADDRESS__','www\u200b.has-station\u200b.com')}`;
 const html=template.render({category,title,greeting:'Hi '+(name||'there')+',',intro,text:body,...(footer?{footer}:{})}).replace(/<p[^>]*>__SETUP_CODE__<\/p>/,codeBox(code)).replace('www.has-station.com/setup',typed('www&#8203;.has-station&#8203;.com/&#8203;setup')).replace('__LOGIN_ADDRESS__',typed('www&#8203;.has-station&#8203;.com')).replace('<br>Do not reply to this email.','');
 return {text,html};
}
// Issues a fresh code and renders the email in one step.
function codeEmail({email,accountCreated,now,...rest}){
 const code=issue(email,{now,accountCreated});
 return renderSetupCodeEmail({...rest,email,code,expires:expiresAt(email)});
}
module.exports={use,issue,find,expiresAt,usesSetupCode,renderSetupCodeEmail,codeEmail};
