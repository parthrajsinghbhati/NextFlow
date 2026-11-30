// A read-only custom-format backup using a native PostgreSQL client.
// Credentials are passed in the child environment, never argv or logs.
const {spawn}=require('node:child_process');
const fs=require('node:fs');const path=require('node:path');const {pipeline}=require('node:stream/promises');
async function main(){
 const url=new URL(process.env.DATABASE_URL||'');
 const values=[url.hostname,url.port||'5432',decodeURIComponent(url.username),decodeURIComponent(url.password),decodeURIComponent(url.pathname.slice(1)),url.searchParams.get('sslmode')||'require',url.searchParams.get('channel_binding')||'prefer'];
 if(values.some(value=>/[\r\n\0]/.test(value)))throw Error('Unsupported connection value');
 const dir=path.resolve('.backups');fs.mkdirSync(dir,{recursive:true,mode:0o700});
 const filename=path.join(dir,`nextflow-${new Date().toISOString().replace(/[:.]/g,'-')}.dump`);
 const names=['PGHOST','PGPORT','PGUSER','PGPASSWORD','PGDATABASE','PGSSLMODE','PGCHANNELBINDING'];
 const env={...process.env,...Object.fromEntries(names.map((name,index)=>[name,values[index]]))};
 delete env.DATABASE_URL;
 const child=spawn(process.env.PG_DUMP_PATH||'pg_dump',['--format=custom','--no-owner','--no-privileges'],{env,stdio:['ignore','pipe','pipe']});
 // Suppress provider diagnostics rather than risk printing a credential-containing connection error.
 child.stderr.resume();
 const exited=new Promise((resolve,reject)=>{child.once('error',()=>reject(Error('Could not start native pg_dump; install PostgreSQL client tools or set PG_DUMP_PATH')));child.once('close',code=>code===0?resolve():reject(Error('Backup failed; source database was not changed')));});
 const output=pipeline(child.stdout,fs.createWriteStream(filename,{flags:'wx',mode:0o600}));
 try {
  await Promise.all([output,exited]);
 } catch(error) {
  child.kill();await Promise.allSettled([output,exited]);fs.rmSync(filename,{force:true});throw error;
 }
 console.log(JSON.stringify({backup:filename,bytes:fs.statSync(filename).size}));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
