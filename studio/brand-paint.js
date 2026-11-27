// Upload -> automatic local artwork extraction -> draw. No manual selection step.
(()=>{
const $=id=>document.getElementById(id),make=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
let busy=false,restoreGeneration=0;
function colors(images){const hist=new Map();for(const im of images){const c=make(96,96),x=c.getContext('2d');x.drawImage(im,0,0,96,96);const d=x.getImageData(0,0,96,96).data;for(let i=0;i<d.length;i+=4){if(d[i+3]<180)continue;const p=[d[i],d[i+1],d[i+2]];if(Math.min(...p)>220||Math.max(...p)-Math.min(...p)<35&&Math.max(...p)>100)continue;const q=p.map(v=>Math.min(255,Math.round(v/24)*24)),key=q.join(',');hist.set(key,(hist.get(key)||0)+1);}}
 const picked=[];for(const [key] of [...hist].sort((a,b)=>b[1]-a[1])){const p=key.split(',').map(Number);if(picked.every(q=>Math.hypot(...q.map((v,k)=>v-p[k]))>85))picked.push(p);if(picked.length===3)break;}
 if(!picked.length)picked.push([25,25,25]);const hex=p=>'#'+p.map(v=>v.toString(16).padStart(2,'0')).join('');return [hex(picked[0]),'#faf7ef',hex(picked[1]||picked[0]),'#f1eee5',hex(picked[2]||picked[0]),'#fffdf7'];
}
function cut(source,box,remove){const [x0,y0,w,h]=box,c=make(w,h),x=c.getContext('2d');x.drawImage(source,x0,y0,w,h,0,0,w,h);const im=x.getImageData(0,0,w,h),d=im.data,bg=[d[0],d[1],d[2]],edge=[[],[],[]];for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++)if(!yy||!xx||xx===w-1||yy===h-1){const j=(yy*w+xx)*4;if(d[j+3]>180)for(let k=0;k<3;k++)edge[k].push(d[j+k]);}if(edge[0].length)for(let k=0;k<3;k++){edge[k].sort((a,b)=>a-b);bg[k]=edge[k][edge[k].length>>1];}
 // Only a nearly uniform border is a valid flat matte. Preserve multi-color artwork otherwise.
 let border=0,same=0;for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++)if(!y||!xx||xx===w-1||y===h-1){const j=(y*w+xx)*4;border++;if(d[j+3]<32||Math.hypot(...bg.map((v,k)=>v-d[j+k]))<42)same++;}
 if(remove&&same/border>.5){for(let i=0;i<d.length;i+=4){const distance=Math.max(...bg.map((v,k)=>Math.abs(v-d[i+k])));if(distance<30)d[i+3]=0;else if(distance<80)d[i+3]*=(distance-30)/50;}x.putImageData(im,0,0);}
 let left=w,top=h,right=0,bottom=0,count=0;for(let y=0;y<h;y++)for(let xx=0;xx<w;xx++)if(d[(y*w+xx)*4+3]>40){left=Math.min(left,xx);right=Math.max(right,xx);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;}if(count<16)throw Error('No visible artwork in this selection. Try a different area.');
 const out=make(right-left+5,bottom-top+5);out.getContext('2d').drawImage(c,left,top,right-left+1,bottom-top+1,2,2,right-left+1,bottom-top+1);return out;
}

async function imageCanvas(src){const im=new Image();im.src=src;await im.decode();const c=make(im.naturalWidth,im.naturalHeight);c.getContext('2d').drawImage(im,0,0);return c;}
function transparent(im){const c=make(64,64),x=c.getContext('2d');x.drawImage(im,0,0,64,64);const d=x.getImageData(0,0,64,64).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]<32)n++;return n/4096>.12;}
function apply(art,palette,labels=[],restoring=false){
 const isPanel=canvas=>{const c=make(64,64),x=c.getContext('2d');x.drawImage(canvas,0,0,64,64);const d=x.getImageData(0,0,64,64).data;let n=0;for(let y=4;y<60;y++)for(let xx=4;xx<60;xx++)if(d[(y*64+xx)*4+3]>180)n++;return n/(56*56)>.92;};
 const kept=art.map((canvas,i)=>({canvas,label:labels[i]||'Artwork'})).filter(item=>!isPanel(item.canvas)&&!/\b(lines|pattern|texture|graphic language|background|swatch)\b/i.test(item.label));
 if(!kept.length)throw Error('Only rectangular graphic samples found. No standalone brand marks detected.');art=kept.map(item=>item.canvas);labels=kept.map(item=>item.label);
 window.useUploadedBrand(art,palette,restoring);$('brandhint').textContent=art.length+' artworks · Ready to draw';if(!restoring){try{localStorage.setItem('pattern-strokes-brand-v1',JSON.stringify({marks:art.map(c=>c.toDataURL()),colors:palette,labels}));}catch{$('status').textContent='Artwork ready. Download PNG to keep large drawings.';}}}
$('uploadbrand').onclick=()=>$('brandfiles').click();
$('brandfiles').onchange=async e=>{if(busy)return;busy=true;restoreGeneration++;$('uploadbrand').disabled=true;$('uploadbrand').textContent='Reading your files…';const sources=[],warnings=[];try{
 for(const f of [...e.target.files].slice(0,8)){if(f.size>60e6){warnings.push(f.name+': over 60 MB');continue;}try{sources.push(...await window.readBrandFile(f));}catch(error){warnings.push(f.name+': '+error.message);}}
 if(!sources.length)throw Error(warnings.join(' · ')||'No supported artwork found.');
 const art=[],labels=[];for(const [i,source] of sources.slice(0,8).entries()){
  $('uploadbrand').textContent='Finding artwork '+(i+1)+' / '+Math.min(sources.length,8)+'…';$('status').textContent='Separating graphics from captions. Everything stays on this computer.';
  if(transparent(source)){art.push(cut(source,[0,0,source.width,source.height],false));labels.push('Uploaded artwork');continue;}
  const response=await fetch('/api/extract',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:source.toDataURL('image/png')}),signal:AbortSignal.timeout(120000)});
  if(!response.ok){const result=await response.json().catch(()=>({}));throw Error(result.error||'Local artwork extraction is unavailable. Start the app with python launch.py.');}
  const result=await response.json();for(const item of result.assets||[]){art.push(await imageCanvas(item.image));labels.push(item.label);}
 }
 if(!art.length)throw Error('No complete artwork detected in these files. Try a clearer image or another brandbook page.');
 apply(art,colors(sources),labels);$('status').textContent='Ready · '+art.length+' brand elements extracted automatically'+(warnings.length?' · Some files could not be read':'');
 }catch(error){$('status').textContent=error.message;}finally{busy=false;$('uploadbrand').disabled=false;$('uploadbrand').textContent='＋ Upload brand files';e.target.value='';}};
(async()=>{const generation=restoreGeneration;try{const saved=JSON.parse(localStorage.getItem('pattern-strokes-brand-v1'));if(saved?.marks?.length){const art=await Promise.all(saved.marks.map(imageCanvas));if(generation===restoreGeneration)apply(art,saved.colors,saved.labels||[],true);}}catch{}})();
})();
