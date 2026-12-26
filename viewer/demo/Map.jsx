import React,{useEffect,useState} from 'react';
import {ReactFlow,Background,Handle,Position,BaseEdge,getBezierPath,useReactFlow} from '@xyflow/react';
import {Package,Boxes,Minus,Plus,Maximize,Repeat2,TriangleAlert,Zap,Layers,CodeXml,Braces,Box,Telescope} from 'lucide-react';
const positions=[[0,0],[0,137],[0,274],[483,0],[483,137],[483,274],[723,0],[723,137],[723,274]];
const mobile=[[0,109],[0,208],[0,307],[252,208],[252,406],[252,109],[252,307],[252,505],[0,505]];
const mobileCycle={0:[0,115],2:[252,115],4:[0,300],7:[252,300]};
const icons={'@types/lodash':Braces,'@types/node':CodeXml,vitest:Zap,'is-number':Box,vite:Zap,tinybench:Telescope,'undici-types':Layers};
export function Mark({name}){
  const Icon=icons[name]??Package;
  return <span aria-hidden className={'mark mark-'+name.replace(/\W/g,'')}>
    {name==='lodash'?<b>L</b>:name==='typescript'?<b>TS</b>:<Icon size="65%" strokeWidth={2.1}/>}
  </span>
}
function Card({data:d}){
  const p=d.pkg;
  return <div className={'node '+(d.root?'rootnode':p.cycle.length?'loop':p.unused?'unused':p.direct?'direct':'indirect')+(d.active?' chosen':'')+(d.dim?' faded':'')}>
    {['Left','Right','Top','Bottom'].map(pos=><React.Fragment key={pos}>
      <Handle type="source" position={Position[pos]} id={'from'+pos}/>
      <Handle type="target" position={Position[pos]} id={'to'+pos}/>
    </React.Fragment>)}
    {d.root?<Boxes size={28}/>:<Mark name={p.name}/>}
    <div><strong>{d.root?d.title:p.name}</strong><span>{d.root?'Project root':'v'+p.version}</span></div>
    {!d.root&&(p.cycle.length?<Repeat2 size={17}/>:p.unused||p.affected?<TriangleAlert size={16}/>:null)}
  </div>
}
function Curve(props){
  const {sourceX:x,sourceY:y,targetX:x2,targetY:y2,style,data}=props;
  const path=data.trunk?'M'+x+','+y+' V'+(y2-16)+' Q'+x+','+y2+' '+(x+(x2>x?16:-16))+','+y2+' H'+x2:
    data.back?'M'+x+','+y+' C'+x+','+(y-88)+' '+x2+','+(y2-88)+' '+x2+','+y2:getBezierPath(props)[0];
  return <><BaseEdge path={path} style={style}/><circle cx={x2} cy={y2} r={4} fill={style.stroke}/></>
}
const nodeTypes={card:Card},edgeTypes={curve:Curve};
function Zoom(){
  const flow=useReactFlow();
  return <div className="zoom flex">
    <button title="Zoom out" aria-label="Zoom out" onClick={()=>flow.zoomOut()}><Minus size={17}/></button>
    <button title="Zoom in" aria-label="Zoom in" onClick={()=>flow.zoomIn()}><Plus size={17}/></button>
    <button title="Fit map" aria-label="Fit map" onClick={()=>flow.fitView({padding:0.1,maxZoom:1.2})}><Maximize size={16}/></button>
  </div>
}
export function MapView({report,visible,selected,choose,highlight}){
  const [narrow,set]=useState(innerWidth<760);
  useEffect(()=>{
    const resize=()=>set(innerWidth<760);
    addEventListener('resize',resize);
    return ()=>removeEventListener('resize',resize);
  },[]);
  const match=p=>visible.includes(p);
  const shown=report.items.filter(p=>match(p)||visible.some(v=>v.parents.includes(p.name)));
  const nodes=[],edges=[];
  function add(id,slot,data,ariaLabel){
    const [x,y]=narrow?(slot<0?[126,0]:report.savings?mobile[slot]:mobileCycle[slot]):
      slot<0?[242,137]:positions[slot];
    nodes.push({id,type:'card',position:{x,y},data,ariaLabel,focusable:!data.root&&!data.dim,
      ariaRole:data.root?'group':'button',width:178,height:68});
  }
  add('root',-1,{root:true,title:report.title},report.title);
  for(const pkg of shown)add(pkg.name,pkg.slot,{pkg,dim:!match(pkg),active:pkg===selected},
    pkg.name+' '+pkg.version+' '+(pkg.direct?'direct':'indirect')+(pkg.cycle.length?' cycle':''));
  function edge(source,target,back=false){
    const from=nodes.find(n=>n.id===source),to=nodes.find(n=>n.id===target);
    if(!from||!to)return;
    const reverse=from.position.x>to.position.x;
    const active=selected?.name===target||selected?.parents.includes(target);
    const loop=highlight&&from.data.pkg?.cycle.includes(target);
    const stroke=loop?'var(--cycle)':active?'var(--accent)':to.data.pkg.unused?'var(--amber)':'var(--edge)';
    const trunk=narrow&&source==='root',vertical=narrow&&from.position.x===to.position.x;
    edges.push({id:source+'-'+target,source,target,type:'curve',data:{back,trunk},
      sourceHandle:'from'+(back?'Top':trunk||vertical?'Bottom':reverse?'Left':'Right'),
      targetHandle:'to'+(back||vertical?'Top':reverse?'Right':'Left'),
      style:{stroke,strokeWidth:loop||active?2.6:1.8,strokeDasharray:loop||to.data.pkg.unused?'6 5':undefined}});
  }
  for(const pkg of shown)if(pkg.direct)edge('root',pkg.name);
  for(const [a,b] of report.edges)edge(a,b,b==='cart-kit');
  return <div className={'canvas '+(highlight?'highlight':'')}>
    <ReactFlow key={shown.map(p=>p.name).join()+narrow} nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
      nodesConnectable={false} nodesDraggable={false} edgesFocusable={false} elementsSelectable={false}
      onNodeClick={(_,n)=>{if(n.data.pkg&&!n.data.dim)choose(n.data.pkg)}}
      onKeyDown={e=>{
        if(!['Enter',' '].includes(e.key))return;
        const n=nodes.find(item=>item.id===e.target.closest('.react-flow__node')?.dataset.id);
        if(n?.focusable){e.preventDefault();choose(n.data.pkg)}
      }} fitView fitViewOptions={{padding:0.1,maxZoom:1.2}} minZoom={0.2} maxZoom={2} zoomOnScroll={false}
      preventScrolling={false} proOptions={{hideAttribution:true}}>
      <Background gap={17} size={1.15} color="var(--dot)"/>
      <Zoom/>
    </ReactFlow>
  </div>
}
