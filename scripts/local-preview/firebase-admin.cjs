// Stands in for firebase-admin in the local preview. Accounts exist only in memory.
const users=new Map(),started=globalThis.localPreviewStarted;
const app={name:'local-preview',options:{projectId:'has-station',credential:{getAccessToken:async()=>({access_token:'local-preview'})}}};
const make=({uid,email,displayName='',disabled=false,emailVerified=true})=>({uid,email,displayName,disabled,emailVerified,metadata:{creationTime:new Date().toUTCString(),lastSignInTime:new Date().toUTCString()},providerData:[{providerId:'password'}],customClaims:{}});
const ready=import('./sample-data.mjs').then(({people})=>{for(const person of people)users.set(person.id,make({uid:person.id,email:person.loginId,displayName:person.name}));});
const missing=()=>{throw Object.assign(Error('No such preview account.'),{code:'auth/user-not-found'});};
const link=email=>'http://localhost/preview-link?oobCode=local-preview&email='+encodeURIComponent(email);
const auth={
 app,
 verifyIdToken:async token=>{const user=users.get(String(token).replace(/^local-preview\./,''));if(!user||user.disabled)throw Error('Sign in required');return {uid:user.uid,email:user.email,email_verified:true,auth_time:globalThis.localPreviewStarted,exp:globalThis.localPreviewStarted+86400*30,firebase:{sign_in_provider:'password'}};},
 getUser:async uid=>users.get(uid)||missing(),
 getUserByEmail:async email=>[...users.values()].find(user=>user.email.toLowerCase()===String(email).toLowerCase())||missing(),
 getUsers:async ids=>({users:ids.map(id=>users.get(id.uid)).filter(Boolean),notFound:[]}),
 listUsers:async()=>{await ready;return {users:[...users.values()]};},
 createUser:async value=>{const user=make({...value,uid:value.uid||'preview-'+(users.size+1),emailVerified:!!value.emailVerified});user.metadata.lastSignInTime=null;users.set(user.uid,user);return user;},
 updateUser:async(uid,{password,...value})=>Object.assign(users.get(uid)||missing(),value),
 deleteUser:async uid=>{users.delete(uid)||missing();},
 revokeRefreshTokens:async()=>{},setCustomUserClaims:async()=>{},
 createCustomToken:async uid=>'local-preview.'+uid,
 generatePasswordResetLink:async email=>link(email),generateEmailVerificationLink:async email=>link(email),
};
exports.initializeApp=()=>app;
exports.getApps=()=>[app];
exports.getApp=()=>app;
exports.applicationDefault=()=>app.options.credential;
exports.cert=()=>app.options.credential;
exports.getAuth=()=>auth;
// The Admin page asks Google directly for each account's password status; answer from the sample people instead.
const outside=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
 if(!String(url).startsWith('https://identitytoolkit.googleapis.com/'))return outside(url,options);
 await ready;const ids=options?.body&&JSON.parse(options.body).localId,created=(started-86400)*1000;
 return Response.json({users:[...users.values()].filter(user=>!ids||ids.includes(user.uid)).map(user=>({localId:user.uid,createdAt:String(created),passwordUpdatedAt:started*1000,providerUserInfo:[{providerId:'password'}]}))});
};
