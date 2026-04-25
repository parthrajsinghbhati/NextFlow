import { task } from "@trigger.dev/sdk/v3";
import ffmpeg from 'fluent-ffmpeg';
import ffmpegStatic from 'ffmpeg-static';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
const TransloaditClient = require('transloadit');

if (ffmpegStatic) {
  ffmpeg.setFfmpegPath(ffmpegStatic);
}

export const cropImageNode = task({
  id: "crop-image-node",
  run: async (payload: { imageUrl: string, xPercent: number, yPercent: number, widthPercent: number, heightPercent: number }) => {
    
    // Download image
    const response = await fetch(payload.imageUrl);
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    const tempInput = path.join(os.tmpdir(), `${uuidv4()}_input.jpg`);
    const tempOutput = path.join(os.tmpdir(), `${uuidv4()}_output.jpg`);
    
    fs.writeFileSync(tempInput, buffer);

    // Run FFmpeg
    await new Promise((resolve, reject) => {
      const w = `in_w*${payload.widthPercent}/100`;
      const h = `in_h*${payload.heightPercent}/100`;
      const x = `in_w*${payload.xPercent}/100`;
      const y = `in_h*${payload.yPercent}/100`;

      ffmpeg(tempInput)
        .videoFilters(`crop=${w}:${h}:${x}:${y}`)
        .on('end', resolve)
        .on('error', reject)
        .save(tempOutput);
    });

    // Upload to Transloadit
    const client = new TransloaditClient({
      authKey: process.env.NEXT_PUBLIC_TRANSLOADIT_KEY || '',
      authSecret: process.env.TRANSLOADIT_SECRET || ''
    });

    client.addFile('file', tempOutput);
    
    const status = await new Promise<any>((resolve, reject) => {
      client.createAssembly({
        steps: {
          export: {
            use: ":original",
            robot: "/upload/handle"
          }
        }
      }, (err: any, result: any) => {
        if (err) return reject(err);
        resolve(result);
      });
    });

    const outputUrl = status.uploads?.[0]?.ssl_url || status.results?.export?.[0]?.ssl_url;

    // Cleanup
    if (fs.existsSync(tempInput)) fs.unlinkSync(tempInput);
    if (fs.existsSync(tempOutput)) fs.unlinkSync(tempOutput);

    if (!outputUrl) {
      throw new Error("Failed to upload cropped image");
    }

    return { outputUrl };
  },
});
