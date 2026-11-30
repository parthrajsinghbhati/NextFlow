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
/** Reconnect using the last persisted event ID; a transport close is never a terminal result. */
export async function observeRun(runId:string,onEvent:(event:RunEvent)=>void,signal:AbortSignal,fetcher:typeof fetch=fetch) {
  let cursor=0,failures=0;
  while(!signal.aborted) {
    let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
    const abortReader=()=>{void reader?.cancel().catch(()=>undefined);};
    try {
      const response=await fetcher(`/api/runs/${runId}/events?after=${cursor}`,{signal,cache:'no-store'});
      if(!response.ok) {
        const error=await responseError(response);
        if([400,401,403,404].includes(response.status))throw new RunStreamError(error);
        throw new Error(error);
      }
      if(!response.body)throw new Error('Progress stream is unavailable');
      reader=response.body.getReader();signal.addEventListener('abort',abortReader,{once:true});
      if(signal.aborted)abortReader();
      const decoder=new TextDecoder();let buffer='',terminal=false;
      while(!signal.aborted) {
        const {done,value}=await reader.read();if(done)break;
        buffer+=decoder.decode(value,{stream:true}).replace(/\r\n/g,'\n');
        if(buffer.length>1024*1024)throw new RunStreamError('Run event is too large');
        const chunks=buffer.split('\n\n');buffer=chunks.pop() || '';
        for(const chunk of chunks) {
          const event=parseEvent(chunk);if(!event)continue;
          if(event.id!==undefined&&event.id<=cursor)continue;
          if(event.id!==undefined)cursor=event.id;
          onEvent(event);failures=0;
          if(event.event==='complete')terminal=true;
        }
        if(terminal){await reader.cancel();return;}
      }
      // Server streams rotate periodically. EOF triggers reconnection, never success.
      if(buffer.trim())throw new Error('Progress stream ended mid-event');
    }catch(error){
      if(signal.aborted)return;
      if(error instanceof RunStreamError)throw error;
      if(++failures>=5)throw new Error('Progress connection lost. Reload to reconnect; the run continues in the background.');
    }finally{signal.removeEventListener('abort',abortReader);reader?.releaseLock();}
    if(signal.aborted)return;
    try { await wait(Math.min(5000,500*Math.max(1,failures)),signal); }
    catch(error) { if(!signal.aborted)throw error; }
  }
}
