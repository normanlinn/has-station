// One-off: deletes the employee profiles that were kept when their never verified login was removed.
// The daily cleanup does this itself from now on. Without --delete it only reports what it would do.
//   node scripts/delete-unverified-profiles.mjs <EP.DB> <backup folder> [--delete <most profiles to delete>]
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import {deleteUnverifiedProfile} from '../server/unverified-cleanup.js';

const [file,folder,flag,most]=process.argv.slice(2),limit=flag==='--delete'?Number(most):0;
if(!file||!folder||flag&&!(limit>0))throw Error('Usage: delete-unverified-profiles.mjs <EP.DB> <backup folder> [--delete <most>]');
const db=new Database(file,{fileMustExist:true,timeout:60000});
const people=()=>JSON.parse(db.prepare('SELECT data FROM pbb_employees WHERE singleton=1').get().data).employees;
const rows=db.prepare("SELECT c.uid,c.email,a.employee_id employeeId FROM account_unverified_cleanup c JOIN employee_account_creation a ON a.uid=c.uid WHERE c.remove_status='removed' AND a.status='unverified_removed' AND a.employee_id IS NOT NULL").all();
if(limit){
 fs.mkdirSync(folder,{recursive:true,mode:0o700});
 const copy=path.join(folder,'EP-before.DB');if(fs.existsSync(copy))throw Error('Backup already exists: '+copy);
 await db.backup(copy);fs.chmodSync(copy,0o600);
 const check=new Database(copy,{readonly:true});if(check.pragma('integrity_check',{simple:true})!=='ok')throw Error('Backup is damaged');check.close();
}
const undo=Symbol('undo');let before,after,deleted=[];
try{
 db.transaction(()=>{
  before=people();
  for(const row of rows)if(deleteUnverifiedProfile({db,...row}))deleted.push(row.employeeId);
  after=people();
  if(limit&&deleted.length>limit)throw Error(deleted.length+' profiles match, more than '+limit+'. Nothing was deleted.');
  if(!limit)throw undo;
 }).immediate();
}catch(error){if(error!==undo)throw error;}
const gone=before.filter(p=>!after.some(q=>q.id===p.id));
if(limit)fs.writeFileSync(path.join(folder,'profiles.json'),JSON.stringify(gone,null,1),{mode:0o600});
console.log(JSON.stringify({mode:limit?'deleted':'dry run',removedLogins:rows.length,profiles:gone.length,employeesBefore:before.length,employeesAfter:after.length,names:gone.map(p=>`${p.name} (${p.station}/${p.account})`)},null,1));
db.close();
