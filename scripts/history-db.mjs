import {execFileSync,spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import pg from 'pg';

// Reuse an existing local database without moving data or changing credentials.
const parent=process.env.LOCALAPPDATA||homedir();
const previous=join(parent,'DepSurgeon','history-v1');
const current=join(parent,'Unhex','history-v1');
const base=existsSync(join(current,'db.json'))||!existsSync(join(previous,'db.json'))?current:previous;
const database=base===previous?'depsurgeon':'unhex';
const bin=process.env.UNHEX_PG_BIN||'C:/Program Files/PostgreSQL/18/bin';
const data=join(base,'data'),credentials=join(base,'db.json');
const host='127.0.0.1',port=55437;
function run(cmd,args){
  return execFileSync(join(bin,cmd),args,{windowsHide:true,encoding:'utf8',timeout:240000,
    stdio:cmd==='pg_ctl'?'ignore':'pipe'});
}
function active(){
  return spawnSync(join(bin,'pg_ctl'),['-D',data,'status'],{windowsHide:true}).status===0;
}
export function historyURL(){
  if(!existsSync(credentials))return;
  const {password}=JSON.parse(readFileSync(credentials,'utf8'));
  if(!active())run('pg_ctl',['-D',data,'-l',join(base,'server.log'),'-w','start']);
  return 'postgresql://'+database+':'+password+'@'+host+':'+port+'/'+database;
}

async function setup(){
  mkdirSync(base,{recursive:true,mode:0o700});
  if(!existsSync(credentials)){
    const secret=()=>randomBytes(32).toString('hex');
    writeFileSync(credentials,JSON.stringify({admin:secret(),password:secret()}),{mode:0o600,flag:'wx'});
  }
  const {admin,password}=JSON.parse(readFileSync(credentials,'utf8'));
  if(!existsSync(join(data,'PG_VERSION'))){
    const file=join(base,'init-'+randomBytes(8).toString('hex'));
    writeFileSync(file,admin+'\n',{mode:0o600,flag:'wx'});
    try{
      run('initdb',['-D',data,'-U','ds_admin','--encoding=UTF8','--locale=C',
        '--auth=scram-sha-256','--pwfile='+file,'--set=listen_addresses='+host,'--set=port='+port]);
    }finally{unlinkSync(file)}
  }
  const url=historyURL();
  const client=new pg.Client({host,port,user:'ds_admin',password:admin,database:'postgres',connectionTimeoutMillis:5000});
  await client.connect();
  try{
    if(!(await client.query('SELECT 1 FROM pg_roles WHERE rolname=$1',[database])).rowCount){
      if(!/^[0-9a-f]{64}$/.test(password))throw Error('Invalid local credentials');
      await client.query("CREATE ROLE "+database+" LOGIN PASSWORD '"+password+"'");
    }
    if(!(await client.query('SELECT 1 FROM pg_database WHERE datname=$1',[database])).rowCount)
      await client.query('CREATE DATABASE '+database+' OWNER '+database);
  }finally{await client.end()}
  execFileSync(process.execPath,['node_modules/prisma/build/index.js','migrate','deploy'],{
    env:{...process.env,UNHEX_DATABASE_URL:url},stdio:'inherit',windowsHide:true
  });
  console.log('PostgreSQL scan history ready on '+host+':'+port);
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv[2]==='stop'){
    if(active())run('pg_ctl',['-D',data,'-w','stop']);
  }else if(process.argv[2]==='setup'){
    await setup();
  }
}
