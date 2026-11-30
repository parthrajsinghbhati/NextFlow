import sharp from 'sharp';
import { setTimeout as delay } from 'node:timers/promises';
import { cropImage, extractFrame } from '../nodeExecutors';
import { downloadMedia, MAX_IMAGE_BYTES, readBounded, storeImage } from '../media';
import type { GraphNode, NodeType } from './graph';
import { DEFAULT_MODEL, VISION_MODEL, MAX_VISION_IMAGES } from './models';

type Executor = (data: Record<string,unknown>, context: {userId:string;runId:string;signal:AbortSignal}) => Promise<string>;
async function providerFetch(url: string, init: RequestInit, signal: AbortSignal) {
  for(let attempt=0;;attempt++) {
    const response = await fetch(url,{...init,redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(60_000)])});
    if (![429,503].includes(response.status) || attempt>=1) return response;
    await response.body?.cancel(); await delay(1000,undefined,{signal});
  }
}
const executors: Record<NodeType,Executor> = {
  text: async data => String(data.text ?? ''),
  uploadImage: async data => { if(!data.image_url) throw new Error('Upload an image first'); return String(data.image_url); },
  uploadVideo: async data => { if(!data.video_url) throw new Error('Upload a video first'); return String(data.video_url); },
  cropImage: async (data,ctx) => storeImage(ctx.userId,await cropImage(String(data.image_url || ''),Number(data.x_percent ?? 0),Number(data.y_percent ?? 0),Number(data.width_percent ?? 100),Number(data.height_percent ?? 100),ctx.signal,ctx.userId),ctx.runId,ctx.signal),
  extractFrame: async (data,ctx) => storeImage(ctx.userId,await extractFrame(String(data.video_url || ''),data.timestamp as string | number ?? 0,ctx.signal,ctx.userId),ctx.runId,ctx.signal),
  llm: async (data,ctx) => {
    const model = String(data.model || DEFAULT_MODEL);
    const prompt = String(data.user_message || '');
    if(!prompt.trim()) throw new Error('Connect a message before running this node');
    if(model === 'pollinations-flux') {
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${Number(data.img_width || 512)}&height=${Number(data.img_height || 512)}&seed=${Date.now()}`;
      const response = await providerFetch(url,{},ctx.signal);
      if(response.status === 402) { await response.body?.cancel(); throw new Error('Image provider limit reached. Wait at least 45 seconds before retrying.'); }
      const buffer = await readBounded(response,MAX_IMAGE_BYTES);
      const jpeg = await sharp(buffer,{limitInputPixels:40_000_000}).jpeg().toBuffer();
      return storeImage(ctx.userId,jpeg,ctx.runId,ctx.signal);
    }
    if(!process.env.GROQ_API_KEY) throw new Error('Text generation is not configured');
    const images = Array.isArray(data.images) ? [...new Set(data.images as string[])] : [];
    if(images.length>MAX_VISION_IMAGES) throw new Error(`At most ${MAX_VISION_IMAGES} images are supported`);
    if(images.length && model !== VISION_MODEL) throw new Error('Choose a vision model to use images');
    const content: ({type:'text';text:string}|{type:'image_url';image_url:{url:string}})[] = [{type:'text',text:prompt}];
    // Fetch only allowlisted owned media locally; do not give a provider arbitrary URLs.
    for(const url of images) {
      const buffer = await downloadMedia(url,'image',ctx.signal,ctx.userId);
      const jpeg = await sharp(buffer,{limitInputPixels:40_000_000}).resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).jpeg({quality:80}).toBuffer();
      content.push({type:'image_url',image_url:{url:`data:image/jpeg;base64,${jpeg.toString('base64')}`}});
    }
    const response = await providerFetch('https://api.groq.com/openai/v1/chat/completions',{
      method:'POST',headers:{Authorization:`Bearer ${process.env.GROQ_API_KEY}`,'Content-Type':'application/json'},
      body:JSON.stringify({model,max_completion_tokens:2048,...(model === VISION_MODEL ? {reasoning_effort: 'none', reasoning_format: 'hidden'} : {}),messages:[{role:'system',content:String(data.system_prompt || 'You are a helpful assistant.')},{role:'user',content:images.length ? content : prompt}]}),
    },ctx.signal);
    if(!response.ok) throw new Error(`Text provider returned ${response.status}. Please try again later.`);
    const result = JSON.parse((await readBounded(response,512*1024)).toString('utf8'));
    const output = result.choices?.[0]?.message?.content;
    if(typeof output !== 'string' || output.length>64_000) throw new Error('Invalid provider output');
    return output;
  },
};
export function executeNode(node: GraphNode, inputs: Record<string,unknown>, userId: string, signal: AbortSignal, runId: string) {
  return executors[node.type](inputs,{userId,runId,signal});
}
