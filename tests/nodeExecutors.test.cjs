const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {promisify}=require('node:util'),{execFile}=require('node:child_process');
const sharp=require('sharp'),media=require('../lib/media.ts');
const {cropImage,extractFrame,timestampSeconds}=require('../lib/nodeExecutors.ts');
test('crop validates bounds and emits JPEG bytes for PNG input',async()=>{
 const original=media.downloadMedia;
 media.downloadMedia=async()=>sharp({create:{width:20,height:20,channels:3,background:'blue'}}).png().toBuffer();
 try{
  await assert.rejects(()=>cropImage('owned',90,0,100,100),/rectangle/);
  const result=await cropImage('owned',0,0,50,50);const metadata=await sharp(result).metadata();
  assert.equal(metadata.format,'jpeg');assert.equal(metadata.width,10);assert.equal(metadata.height,10);
 }finally{media.downloadMedia=original;}
});
test('timestamps reject invalid propagated text',()=>{
 assert.equal(timestampSeconds('01:30'),90);for(const value of ['1:99','25%','',-1,NaN])assert.throws(()=>timestampSeconds(value),/timestamp/);
});
test('frame extraction reads its result before cleanup and cleans failed jobs',async()=>{
 const fixture=await fs.mkdtemp(path.join(os.tmpdir(),'nextflow-fixture-'));
 const original=media.downloadMedia,makeTemp=fs.mkdtemp;const jobDirs=[];
 try{
  const filename=path.join(fixture,'video.mp4');
  await promisify(execFile)(require('@ffmpeg-installer/ffmpeg').path,['-f','lavfi','-i','color=c=blue:s=32x32:d=1','-c:v','mpeg4','-y',filename]);
  const video=await fs.readFile(filename);
  fs.mkdtemp=async(...args)=>{const dir=await makeTemp(...args);jobDirs.push(dir);return dir;};
  media.downloadMedia=async()=>video;
  const frame=await extractFrame('owned',0);assert.equal((await sharp(frame).metadata()).format,'jpeg');
  media.downloadMedia=async()=>Buffer.from('invalid video');
  await assert.rejects(()=>extractFrame('owned',0),/extraction/);
  for(const dir of jobDirs)await assert.rejects(()=>fs.access(dir),{code:'ENOENT'});
 }finally{media.downloadMedia=original;fs.mkdtemp=makeTemp;await fs.rm(fixture,{recursive:true,force:true});}
});
