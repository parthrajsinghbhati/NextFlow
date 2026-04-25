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

export const extractFrameNode = task({
  id: "extract-frame-node",
  run: async (payload: { videoUrl: string, timestamp: string | number }) => {
    
    // Download video
    const response = await fetch(payload.videoUrl);
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    
    const tempInput = path.join(os.tmpdir(), `${uuidv4()}_input.mp4`);
    const tempOutputDir = os.tmpdir();
    const outputFilename = `${uuidv4()}_frame.jpg`;
    const tempOutput = path.join(tempOutputDir, outputFilename);
    
    fs.writeFileSync(tempInput, buffer);

    let ts = payload.timestamp;
    if (typeof ts === 'string' && ts.trim() === '') {
      ts = 0;
    }

    // Run FFmpeg to extract frame
    await new Promise<void>((resolve, reject) => {
      ffmpeg(tempInput)
        .on('end', () => resolve())
        .on('error', reject)
        .screenshots({
          count: 1,
          timestamps: [String(ts)],
          filename: outputFilename,
          folder: tempOutputDir,
        });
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
      throw new Error("Failed to upload extracted frame");
    }

    return { outputUrl };
  },
});
