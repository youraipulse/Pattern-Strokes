"""Automatic local object regions -> transparent source assets. No brand-specific coordinates."""
import base64,io,os,re,threading,time
from pathlib import Path
import numpy as np
from PIL import Image

os.environ['HF_HUB_OFFLINE']='1'
_lock=threading.Lock()
_runtime=None
def extract(image):
 global _runtime
 import torch
 from transformers import Florence2ForConditionalGeneration,Florence2Processor
 started=time.monotonic()
 with _lock:
  if _runtime is None:
   torch.set_num_threads(6)
   folder=Path(os.environ.get('PATTERN_STROKES_MODEL_DIR',Path(__file__).resolve().parent/'models/florence-2-base-ft'))
   processor=Florence2Processor.from_pretrained(folder,local_files_only=True)
   model=Florence2ForConditionalGeneration.from_pretrained(folder,local_files_only=True,dtype=torch.float32).eval()
   _runtime=(processor,model)
  processor,model=_runtime
  image=image.convert('RGB')
  def infer(task,text='',tokens=768):
   inputs=processor(text=task+text,images=image,return_tensors='pt')
   with torch.inference_mode():ids=model.generate(**inputs,max_new_tokens=tokens,num_beams=1,do_sample=False)
   raw=processor.batch_decode(ids,skip_special_tokens=False)[0]
   return processor.post_process_generation(raw,task=task,image_size=image.size).get(task,{})
  ocr=infer('<OCR_WITH_REGION>')
  objects=infer('<OD>')
  captions=[]
  text_boxes=[]
  wordmarks=[]
  for quad,label in zip(ocr.get('quad_boxes',[]),ocr.get('labels',[])):
   box=[min(quad[::2]),min(quad[1::2]),max(quad[::2]),max(quad[1::2])]
   text_boxes.append(box)
   # Small descriptive captions provide object names, never image assets.
   if re.search(r'\b(motif|emblem|icon|illustration|symbol|silhouette|ribbon)\b',label,re.I):
    caption=re.sub(r'\bmotif\b','',label,flags=re.I).strip(' .')
    if 2<len(caption)<65:captions.append(caption)
   # Only a large heading in the top half can qualify as a standalone wordmark.
   elif box[3]-box[1]>image.height*.06 and box[1]<image.height*.5 and len(label.split())<=3:
    wordmarks.append({'box':box,'label':label,'kind':'wordmark'})
  candidates=[{'box':box,'label':label,'kind':'object'} for box,label in zip(objects.get('bboxes',[]),objects.get('labels',[]))]
  if captions:
   grounded=infer('<CAPTION_TO_PHRASE_GROUNDING>','. '.join(dict.fromkeys(captions[:8]))+'.',512)
   candidates.extend({'box':box,'label':label,'kind':'object'} for box,label in zip(grounded.get('bboxes',[]),grounded.get('labels',[])))
  candidates+=wordmarks
  W,H=image.size
  def area(b):return max(0,b[2]-b[0])*max(0,b[3]-b[1])
  def overlap(a,b):return area([max(a[0],b[0]),max(a[1],b[1]),min(a[2],b[2]),min(a[3],b[3])])
  candidates=[c for c in candidates if min(c['box'][2]-c['box'][0],c['box'][3]-c['box'][1])>=24 and .0008<area(c['box'])/(W*H)<.48]
  # Prefer a whole grouped illustration to individual overlapping object detections.
  ordered=sorted(candidates,key=lambda c:(c['kind']=='wordmark',-area(c['box'])))
  regions=[]
  for c in ordered:
   if any(overlap(c['box'],q['box'])/area(c['box'])>.78 for q in regions):continue
   if c['kind']=='object' and any(overlap(c['box'],b)/area(c['box'])>.4 for b in text_boxes):continue
   regions.append(c)
  assets=[];signatures=[]
  for region in regions[:14]:
   b=region['box'];pad=max(4,round(min(b[2]-b[0],b[3]-b[1])*.025))
   box=[max(0,int(b[0])-pad),max(0,int(b[1])-pad),min(W,int(b[2])+pad),min(H,int(b[3])+pad)]
   crop=image.crop(box);rgb=np.asarray(crop).astype(np.float32)
   edges=np.concatenate([rgb[0],rgb[-1],rgb[:,0],rgb[:,-1]])
   bg=np.median(edges,axis=0)
   consistency=np.mean(np.max(np.abs(edges-bg),axis=1)<48)
   # A detection with no stable matte is not silently returned as a rectangular stamp.
   if consistency<.48:continue
   delta=np.max(np.abs(rgb-bg),axis=2)
   alpha=np.clip((delta-18)/48,0,1)
   # Undo the original matte on partially covered edge pixels.
   straight=np.clip((rgb-bg*(1-alpha[...,None]))/np.maximum(alpha[...,None],.001),0,255)
   rgba=np.dstack([straight,alpha*255]).astype('uint8');out=Image.fromarray(rgba)
   bounds=out.getbbox()
   if not bounds:continue
   out=out.crop(bounds)
   if min(out.size)<16:continue
   signature=np.asarray(out.getchannel('A').resize((40,40))).astype(float)/255
   ratio=out.width/out.height
   if any(abs(np.log(ratio/old_ratio))<.18 and np.mean(np.abs(signature-old))<.12 for old,old_ratio in signatures):continue
   signatures.append((signature,ratio))
   buf=io.BytesIO();out.save(buf,format='PNG')
   assets.append({'image':'data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode(),'label':region['label'],'box':box,'kind':region['kind']})
  return {'assets':assets[:10],'seconds':round(time.monotonic()-started,2),'regions':len(regions)}
