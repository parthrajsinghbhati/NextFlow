export type RunEvent = {event:string;data:Record<string,unknown>;id?:number};
export class RunStreamError extends Error {}
export function parseEvent(chunk:string): RunEvent | null {
  let event='',id:number|undefined;const data:string[]=[];
  for(const line of chunk.split('\n')) {
    if(line.startsWith('event:'))event=line.slice(6).trim();
    else if(line.startsWith('data:'))data.push(line.slice(5).trimStart());
    else if(line.startsWith('id:'))id=Number(line.slice(3).trim());
  }
  if(!event || !data.length)return null;
  const parsed:unknown=JSON.parse(data.join('\n'));
  if(!parsed || typeof parsed!=='object'||Array.isArray(parsed))throw new RunStreamError('Invalid run event');
  return {event,data:parsed as Record<string,unknown>,...(Number.isSafeInteger(id)?{id}:{})};
}
export async function responseError(response:Response) {
  const text=await response.text();
  try{return String(JSON.parse(text).error || 'Request failed');}catch{return text || 'Request failed';}
}
const wait=(ms:number,signal:AbortSignal)=>new Promise<void>((resolve,reject)=>{
  const abort=()=>{clearTimeout(timer);reject(signal.reason);};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
  signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();
});
/** Read persisted progress in short requests so hosting proxies cannot buffer live updates. */
export async function observeRun(runId:string,onEvent:(event:RunEvent)=>void,signal:AbortSignal,fetcher:typeof fetch=fetch) {
  let cursor=0,failures=0;
  while(!signal.aborted) {
    try {
      const response=await fetcher(`/api/runs/${runId}/events?poll=1&after=${cursor}`,{signal:AbortSignal.any([signal,AbortSignal.timeout(15_000)]),cache:'no-store'});
      if(!response.ok) {
        const error=await responseError(response);
        if([400,401,403,404].includes(response.status))throw new RunStreamError(error);
        throw new Error(error);
      }
      const batch=await response.json();
      if(!Array.isArray(batch.events))throw new RunStreamError('Invalid run progress response');
      if(signal.aborted)return;
      for(const event of batch.events as RunEvent[]) {
        if(event.id!==undefined&&event.id<=cursor)continue;
        onEvent(event);
        if(event.id!==undefined)cursor=event.id;
        if(event.event==='complete')return;
      }
      failures=0;
      if(batch.more)continue;
    } catch(error) {
      if(signal.aborted)return;
      if(error instanceof RunStreamError)throw error;
      if(++failures>=5)throw new Error('Progress connection lost. Reload to reconnect; the run continues in the background.');
    }
    try { await wait(Math.min(5000,1000*Math.max(1,failures)),signal); }
    catch(error) { if(!signal.aborted)throw error; }
  }
}
