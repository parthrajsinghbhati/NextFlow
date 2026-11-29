import {responseError} from './runClient';
export async function uploadMedia(file:File,kind:'image'|'video') {
  const max=(kind==='image'?10:50)*1024*1024;
  if(!file.type.startsWith(`${kind}/`))throw new Error(`Please select a ${kind} file`);
  if(file.size>max)throw new Error(`Maximum ${kind} size is ${kind==='image'?10:50} MB`);
  const signed=await fetch('/api/uploads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind})});
  if(!signed.ok)throw new Error(await responseError(signed));
  const {cloud,apiKey,params,signature}=await signed.json();
  const form=new FormData();form.append('file',file);
  for(const [key,value] of Object.entries(params))form.append(key,String(value));
  form.append('api_key',apiKey);form.append('signature',signature);
  const uploaded=await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${kind}/upload`,{method:'POST',body:form,signal:AbortSignal.timeout(120_000)});
  if(!uploaded.ok)throw new Error('Upload failed. Check the file format and try again.');
  const result=await uploaded.json();
  const registered=await fetch('/api/uploads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,publicId:result.public_id})});
  if(!registered.ok)throw new Error(await responseError(registered));
  return (await registered.json()).url as string;
}
