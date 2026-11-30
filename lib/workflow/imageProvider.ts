import { randomInt } from 'node:crypto';
import { MAX_IMAGE_BYTES, readBounded } from '../media';

/** Pollinations' maintained API. Credentials stay in headers, never image URLs. */
export async function generateImage(prompt: string, width: number, height: number, signal: AbortSignal, fetcher: typeof fetch = fetch) {
  const key=process.env.POLLINATIONS_API_KEY;
  if(!key?.startsWith('sk_'))throw new Error('Image generation is not configured. Add a server-side Pollinations secret API key, or choose a text model.');
  const url=new URL(`https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}`);
  url.search=new URLSearchParams({model:'flux',width:String(width),height:String(height),seed:String(randomInt(0,2147483647))}).toString();
  let response:Response;
  try {
    response=await fetcher(url,{headers:{Authorization:`Bearer ${key}`},redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(60_000)])});
  } catch {
    signal.throwIfAborted();
    throw new Error('The image provider could not finish the request. Try again later.');
  }
  if(!response.ok) {
    await response.body?.cancel();
    const message=response.status===401||response.status===403?'Image provider rejected its API key or model permission. Check the server configuration.':
      response.status===402?'Image provider balance is exhausted. Check the Pollinations account.':
      response.status===429?'Image provider rate limit reached. Try again later.':
      response.status>=500?'Image provider is temporarily unavailable. Try again later.':`Image provider rejected the request (${response.status}).`;
    throw new Error(message);
  }
  if(!response.headers.get('content-type')?.startsWith('image/')) {
    await response.body?.cancel();throw new Error('Image provider returned an invalid image response.');
  }
  // Do not replay image generation automatically: a previous request may have been billed.
  return readBounded(response,MAX_IMAGE_BYTES);
}
