import {scanGithub} from './github.js';
import {checkProject} from './project.js';
import {scanReport} from './output.js';
import {advisories} from './advisories.js';

try {
  const [mode,input,ref,lookup]=process.argv.slice(2);
  if(mode==='github'){
    const {direct,...report}=await scanGithub(input,ref,lookup==='osv');
    console.log(JSON.stringify({direct,report:{...report,inventory:direct},revision:report.github.revision}));
  }else{
    const project=checkProject(input);
    const data=JSON.parse(scanReport(input,true,project));
    if(lookup==='osv')data.advisories=await advisories(project.lock.packages);
    console.log(JSON.stringify({report:data,direct:data.inventory,revision:data.revision}));
  }
} catch(error) {
  const message=error instanceof Error ? error.message : 'Analysis failed.';
  console.log(JSON.stringify({error:message.slice(0,500)}));
  process.exitCode=1;
}
