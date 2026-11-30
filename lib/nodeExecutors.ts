import sharp from 'sharp';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { downloadMedia } from './media';

export async function cropImage(imageUrl: string, x: number, y: number, width: number, height: number, signal?: AbortSignal): Promise<Buffer> {
  const values = [x,y,width,height].map(Number);
  if (values.some(v => !Number.isFinite(v) || v < 0 || v > 100) || width <= 0 || height <= 0 || x + width > 100 || y + height > 100) throw new Error('Crop rectangle must fit inside the image');
  const buffer = await downloadMedia(imageUrl,'image',signal);
  const image = sharp(buffer,{limitInputPixels:40_000_000});
  const meta = await image.metadata();
  if (!meta.width || !meta.height) throw new Error('Invalid image dimensions');
  const left = Math.floor(meta.width * x / 100), top = Math.floor(meta.height * y / 100);
  return image.extract({left,top,width:Math.min(meta.width-left,Math.max(1,Math.floor(meta.width*width/100))),height:Math.min(meta.height-top,Math.max(1,Math.floor(meta.height*height/100)))}).jpeg().toBuffer();
}
export function timestampSeconds(timestamp: string | number) {
  if (typeof timestamp === 'string' && !/^\d+(?::[0-5]\d){0,2}(?:\.\d+)?$/.test(timestamp)) throw new Error('Invalid timestamp');
  const value = typeof timestamp === 'number' ? timestamp : timestamp.split(':').reduce((sum,part)=>sum*60+Number(part),0);
  if (!Number.isFinite(value) || value < 0 || value > 86_400) throw new Error('Invalid timestamp');
  return value;
}
export async function extractFrame(videoUrl: string, timestamp: string | number, signal?: AbortSignal): Promise<Buffer> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'nextflow-'));
  try {
    const input = path.join(dir,'input.mp4'), output = path.join(dir,'frame.jpg');
    await fs.writeFile(input,await downloadMedia(videoUrl,'video',signal));
    const configuredPath = process.env.FFMPEG_PATH;
    if (configuredPath) ffmpeg.setFfmpegPath(configuredPath);
    else {
      ffmpeg.setFfmpegPath(ffmpegInstaller.path);
    }
    await new Promise<void>((resolve,reject)=>{
      const command = ffmpeg(input).inputOptions(['-protocol_whitelist file,pipe']).seekInput(timestampSeconds(timestamp)).frames(1).format('image2').output(output);
      const abort = () => command.kill('SIGKILL');
      const timer = setTimeout(abort,30_000);
      const cleanup = () => {clearTimeout(timer);signal?.removeEventListener('abort',abort);};
      command.on('end',()=>{cleanup();resolve();}).on('error',()=>{cleanup();reject(new Error('Frame extraction failed or timed out'));});
      if (signal?.aborted) { cleanup(); reject(new Error('Run cancelled')); return; }
      command.run(); signal?.addEventListener('abort',abort,{once:true});
      if (signal?.aborted) abort();
    });
    return await fs.readFile(output);
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
}
