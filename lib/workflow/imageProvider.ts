import { randomInt } from 'node:crypto';
import { MAX_IMAGE_BYTES, readBounded } from '../media';

/** Uses the Workers Free allowance. There is deliberately no paid-provider fallback. */
export async function generateImage(prompt: string, width: number, height: number, signal: AbortSignal, fetcher: typeof fetch = fetch) {
  const account=process.env.CLOUDFLARE_ACCOUNT_ID?.trim(),key=process.env.CLOUDFLARE_API_TOKEN?.trim();
  if(!account||!/^[a-f0-9]{32}$/i.test(account)||!key)throw new Error('Free image generation is not configured. Set up Cloudflare Workers AI on its Free plan, or choose a text model.');
  if(!/^[\x21-\x7e]+$/.test(key))throw new Error('Cloudflare API token contains invalid characters. Copy only the token value into Vercel, then redeploy.');
  if(!prompt.trim()||prompt.length>2048)throw new Error('Image prompts must contain 1–2,048 characters. Shorten the connected text.');
  if(![width,height].every(value=>Number.isInteger(value)&&value>=256&&value<=1024))throw new Error('Image output dimensions must be between 256 and 1024 pixels.');
  const url=new URL(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/@cf/black-forest-labs/flux-1-schnell`);
  let response:Response;
  try {
    response=await fetcher(url,{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({prompt,steps:4,seed:randomInt(0,2147483647)}),redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(60_000)])});
  } catch (error) {
    signal.throwIfAborted();
    // Never expose upstream error messages: they can contain credentials or request details.
    const cause=error instanceof Error?error.cause:undefined;
    const code=cause&&typeof cause==='object'&&'code' in cause?String(cause.code):'';
    if(error instanceof Error&&error.name==='TimeoutError')throw new Error('Free image generation timed out. Try again later.');
    const diagnostic=['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET','ERR_INVALID_CHAR','ERR_INVALID_ARG','ERR_INVALID_ARG_TYPE','ERR_INVALID_ARG_VALUE'].includes(code)?` (${code})`:'';
    throw new Error(`The app could not connect to Cloudflare image generation${diagnostic}. Check the deployment configuration and try again.`);
  }
  if(!response.ok) {
    let codes:number[]=[];
    try {
      const details=JSON.parse((await readBounded(new Response(response.body,{headers:response.headers}),16_384)).toString('utf8'));
      if(Array.isArray(details.errors))codes=details.errors.flatMap((entry:unknown)=>{
        if(!entry||typeof entry!=='object'||!('code' in entry))return [];
        return typeof entry.code==='number'&&Number.isSafeInteger(entry.code)&&entry.code>0?[entry.code]:[];
      }).slice(0,3);
    } catch { /* Error bodies are optional; never display upstream text or credentials. */ }
    const message=response.status===401||response.status===403?'Cloudflare rejected the API token or Workers AI permission. Check the app configuration.':
      response.status===402?'Free image generation is unavailable for this account. Check the Workers Free allowance.':
      response.status===429?'Free image service quota or rate limit reached. Try again later.':
      response.status>=500?'Free image service is temporarily unavailable. Try again later.':`Free image service rejected the request (${response.status}).`;
    throw new Error(`${message}${codes.length?` Cloudflare code: ${codes.join(', ')}.`:''}`);
  }
  if(!response.headers.get('content-type')?.includes('application/json')) {
    await response.body?.cancel();throw new Error('Image provider returned an invalid image response.');
  }
  // The REST API wraps the generated base64 JPEG in result.image.
  const json=(await readBounded(response,Math.ceil(MAX_IMAGE_BYTES/3)*4+16384)).toString('utf8');
  let body:{success?:boolean;result?:{image?:string}};
  try{body=JSON.parse(json);}catch{throw new Error('Free image service returned an invalid image response.');}
  const encoded=body?.result?.image;
  if(body?.success!==true||typeof encoded!=='string'||!encoded.length||encoded.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw new Error('Free image service returned an invalid image response.');
  const image=Buffer.from(encoded,'base64');
  if(!image.length||image.length>MAX_IMAGE_BYTES)throw new Error('Generated image exceeds the size limit.');
  // Fixed four-step inference; no automatic retries consume additional free allowance.
  return image;
}
