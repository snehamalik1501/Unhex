import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {PrismaPg} from '@prisma/adapter-pg';
import {PrismaClient,type Prisma} from './generated/prisma/client.js';
import {compareDirect,type Direct} from './changes.js';

const toolVersion:string=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
const meta={id:true,project:true,label:true,revision:true,createdAt:true,toolVersion:true} as const;
export const localKey=(root:string)=>'local:'+createHash('sha256').update(root).digest('hex');
export type Snapshot={revision:string;direct:Direct[];report:Prisma.InputJsonObject};

export function history(url:string,roots:string[]){
  const adapter=new PrismaPg({connectionString:url,connectionTimeoutMillis:3000,max:3});
  const db=new PrismaClient({adapter});
  const allowed={OR:[{project:{in:roots.map(localKey)}},{project:{startsWith:'github:'}}]};
  const orderBy=[{createdAt:'desc'},{id:'desc'}] as const;
  async function lock(tx:Prisma.TransactionClient,project:string){
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${project}))`;
  }
  async function prune(tx:Prisma.TransactionClient,project:string,keep:number){
    const recent=await tx.scanRun.findMany({where:{project},orderBy:[...orderBy],take:keep,select:{id:true}});
    return tx.scanRun.deleteMany({where:{project,id:{notIn:recent.map(r=>r.id)}}});
  }
  return {
    async save(project:string,label:string,snapshot:Snapshot){
      return db.$transaction(async tx=>{
        await lock(tx,project);
        const saved=await tx.scanRun.create({data:{project,label,toolVersion,...snapshot},select:meta});
        const rule=await tx.scanRetention.findUnique({where:{project}});
        if(rule)await prune(tx,project,rule.keep);
        return saved;
      });
    },
    async remove(id:string){
      return (await db.scanRun.deleteMany({where:{...allowed,id}})).count===1;
    },
    async retention(id:string,keep:number|null){
      return db.$transaction(async tx=>{
        const row=await tx.scanRun.findFirst({where:{...allowed,id},select:{project:true}});
        if(!row)return null;
        const {project}=row;
        await lock(tx,project);
        if(keep===null){
          await tx.scanRetention.deleteMany({where:{project}});
          return {count:0};
        }
        await tx.scanRetention.upsert({where:{project},create:{project,keep},update:{keep}});
        return prune(tx,project,keep);
      });
    },
    async list(){
      const runs=await db.scanRun.findMany({where:allowed,select:meta,orderBy:[...orderBy],take:100});
      const rules=await db.scanRetention.findMany({where:{project:{in:runs.map(r=>r.project)}}});
      const limits=new Map(rules.map(rule=>[rule.project,rule.keep]));
      return runs.map(r=>({...r,keep:limits.get(r.project)??null}));
    },
    async load(id:string){
      return db.scanRun.findFirst({where:{...allowed,id},select:{...meta,report:true}});
    },
    async compare(before:string,after:string){
      const runs=await db.scanRun.findMany({where:{...allowed,id:{in:[before,after]}},select:{...meta,direct:true}});
      const a=runs.find(r=>r.id===before),b=runs.find(r=>r.id===after);
      if(!a||!b||a.project!==b.project||before===after)return null;
      return compareDirect(a.direct as Direct[],b.direct as Direct[]);
    },
    close:()=>db.$disconnect()
  };
}
