/** One shared preparation budget for all effects and enemy colours. */
export function createGpuWorkQueue(schedule,clock=()=>performance.now(),{budgetMs=2,maxJobs=4}={}){
 const jobs=[];let scheduled=false;const stats={jobs:0,batches:0,maxBatchMs:0};
 function scheduleNext(){if(scheduled||!jobs.length)return;scheduled=true;schedule(run);}
 function run(){scheduled=false;const start=clock();let count=0;stats.batches++;
  while(jobs.length&&count++<maxJobs){const job=jobs.shift();try{job.resolve(job.work());}catch(e){job.reject(e);}stats.jobs++;if(clock()-start>=budgetMs)break;}
  stats.maxBatchMs=Math.max(stats.maxBatchMs,clock()-start);scheduleNext();
 }
 return {enqueue(work){return new Promise((resolve,reject)=>{jobs.push({work,resolve,reject});scheduleNext();});},stats};
}
const schedule=fn=>typeof document==='undefined'||document.hidden?setTimeout(fn,16):requestAnimationFrame(fn);
export const gpuWork=createGpuWorkQueue(schedule);
