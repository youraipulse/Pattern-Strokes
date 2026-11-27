const $=id=>document.getElementById(id),canvas=$('canvas'),ctx=canvas.getContext('2d'),S=1024,D=1.5;
const themes={electric:{colors:['#171817','#fffdf8','#171817','#fffdf8','#171817','#fffdf8'],paper:'#fffdf8',petals:6}};
const brushes=[['ribbon','Ribbon'],['bloom','Scatter'],['contour','Outline'],['loops','Orbit'],['confetti','Confetti'],['spark','Accent']];
let strokes=[],future=[],active=null,selected=0,size=96,serial=0,sheet=false,pointer=null,inside=false,seed=1,gesture=0;
const textures=new Map(),layer=document.createElement('canvas');layer.width=layer.height=1536;const lx=layer.getContext('2d');
const rng=value=>{let n=value>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)};
let brandArt=[],backgroundImage=null,backgroundRevision=0;
const theme=()=>themes[$('theme').value];
function pair(index){const p=theme().colors,i=((index%3)+3)%3;return [p[i*2],p[i*2+1]];}
function motif(x,kind,r,t,index=0){if(!brandArt.length)return;const m=brandArt[Math.abs(index)%brandArt.length],w=r*2.5,h=w*m.height/m.width,fit=Math.min(1,r*2.7/h);x.drawImage(m,-w*fit/2,-h*fit/2,w*fit,h*fit);}
function texture(kind,a,b,detail=1,variation=0){
 const key=[kind,a,b,detail,variation,$('theme').value].join('|');if(textures.has(key))return textures.get(key);
 const T=384,c=document.createElement('canvas');c.width=c.height=T*2;const x=c.getContext('2d');x.scale(2,2);x.fillStyle=b;x.fillRect(0,0,T,T);x.fillStyle=x.strokeStyle=a;
 const random=rng(701+variation*313),t=theme();
 if(brandArt.length)brandTexture(x,kind,T,random,a,b);
 if(textures.size>80)textures.clear();textures.set(key,c);return c;
}
function trace(x,points){x.beginPath();x.moveTo(points[0].x,points[0].y);if(points.length===1){x.lineTo(points[0].x+.01,points[0].y);return;}for(let i=1;i<points.length-1;i++){const p=points[i],q=points[i+1];x.quadraticCurveTo(p.x,p.y,(p.x+q.x)/2,(p.y+q.y)/2);}const p=points.at(-1);x.lineTo(p.x,p.y);}
function stamps(x,s){
 const random=rng(s.seed),kind=brushes[s.brush][0],t=theme(),colors=pair(s.color),spacing=s.width*(brandArt.length?(kind==='confetti'?.42:.7):(kind==='confetti'?.11:.35));let walked=0,next=0;
 const put=(p,angle)=>{const offset=(random()-.5)*s.width*(brandArt.length?.3:.65),r=s.width*(brandArt.length?(kind==='confetti'?.12:.2):(kind==='confetti'?.19:.25))*(.7+random()*.55);x.save();x.translate(p.x-Math.sin(angle)*offset,p.y+Math.cos(angle)*offset);x.rotate(brandArt.length?(random()-.5)*.3:angle+(random()-.5)*1.5);x.fillStyle=x.strokeStyle=colors[random()>.22?0:1];motif(x,kind,r,t,Math.floor(random()*Math.max(1,brandArt.length)));x.restore();};
 if(s.points.length===1){put(s.points[0],0);return;}
 for(let i=1;i<s.points.length;i++){const a=s.points[i-1],b=s.points[i],len=Math.hypot(b.x-a.x,b.y-a.y),angle=Math.atan2(b.y-a.y,b.x-a.x);while(next<=walked+len){const v=len?(next-walked)/len:0;put({x:a.x+(b.x-a.x)*v,y:a.y+(b.y-a.y)*v},angle);next+=spacing;}walked+=len;}
}
function paintStroke(s){
 const [a,b]=pair(brandArt.length?s.brush:s.color),kind=brushes[s.brush][0];
 if(['bloom','confetti','spark'].includes(kind)){stamps(ctx,s);return;}
 lx.setTransform(1,0,0,1,0,0);lx.clearRect(0,0,1536,1536);lx.scale(D,D);lx.globalCompositeOperation='source-over';lx.lineCap='round';lx.lineJoin='round';lx.lineWidth=s.width;lx.strokeStyle='#000';trace(lx,s.points);lx.stroke();
 lx.globalCompositeOperation='source-in';const tile=texture(kind,a,b,1,brandArt.length?0:s.seed%4),p=lx.createPattern(tile,'repeat');p.setTransform(brandArt.length?new DOMMatrix().scale(.5*s.detail):new DOMMatrix().translate(s.origin.x,s.origin.y).rotate(s.seed%50-25).scale(.5*s.detail));lx.fillStyle=p;lx.fillRect(0,0,S,S);lx.globalCompositeOperation='source-over';ctx.drawImage(layer,0,0,S,S);
}
function render(){
 ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle=theme().paper;ctx.fillRect(0,0,1536,1536);if(backgroundImage){const im=backgroundImage,k=Math.max(1536/im.width,1536/im.height);ctx.drawImage(im,(1536-im.width*k)/2,(1536-im.height*k)/2,im.width*k,im.height*k);}ctx.scale(D,D);
 if(sheet){const [a,b]=pair(serial),p=ctx.createPattern(texture(brushes[selected][0],a,b,1,seed%4),'repeat');p.setTransform(new DOMMatrix().scale(.5*size/96));ctx.fillStyle=p;ctx.fillRect(0,0,S,S);}else for(const s of strokes)paintStroke(s);
 $('undo').disabled=!strokes.length;$('fill').setAttribute('aria-pressed',sheet);
}
function thumbs(){$('export').disabled=!brandArt.length;$('fill').disabled=!brandArt.length;const box=$('brushes');box.replaceChildren();brushes.forEach(([kind,name],i)=>{const button=document.createElement('button'),c=document.createElement('canvas'),label=document.createElement('span');button.title=name;button.setAttribute('aria-label',name+' brush');button.setAttribute('aria-pressed',i===selected);c.width=180;c.height=128;const [a,b]=pair(i);if(brandArt.length)c.getContext('2d').drawImage(texture(kind,a,b,1,i%4),0,0,180,128);else{c.getContext('2d').fillStyle='#f0f0eb';c.getContext('2d').fillRect(0,0,180,128);button.disabled=true;}label.textContent=name;button.append(c,label);button.onclick=()=>{selected=i;thumbs();if(sheet)render();$('status').textContent=name+' · '+$('theme').selectedOptions[0].text;};box.append(button);});}
function locate(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)/r.width*S,y:(e.clientY-r.top)/r.height*S};}
function newStroke(p){const s={group:gesture,points:[p],brush:selected,color:serial++,width:size,detail:1,seed:++seed*31,origin:{...p}};strokes.push(s);return s;}
let changedAt=0,dirty=false;
function requestDraw(){if(dirty)return;dirty=true;requestAnimationFrame(()=>{dirty=false;render();});}
canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();sheet=false;canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);future=[];gesture++;active=newStroke(locate(e));changedAt=performance.now();render();});
canvas.addEventListener('pointermove',e=>{pointer=locate(e);showCursor();if(!active)return;for(const ev of e.getCoalescedEvents?.()||[e]){const p=locate(ev);if(Math.hypot(p.x-active.points.at(-1).x,p.y-active.points.at(-1).y)>1.5)active.points.push(p);}if($('mix').checked&&performance.now()-changedAt>2000){selected=(selected+1)%brushes.length;active=newStroke({...active.points.at(-1)});changedAt=performance.now();thumbs();}requestDraw();});
function end(){if(!active)return;active=null;if($('mix').checked){selected=(selected+1)%brushes.length;thumbs();}render();save();}
for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,end);
function showCursor(){if(!inside)return;const r=canvas.getBoundingClientRect(),p=pointer||{x:S/2,y:S/2},c=$('cursor');c.hidden=false;c.style.left=p.x/S*r.width+'px';c.style.top=p.y/S*r.height+'px';c.style.width=c.style.height=size/S*r.width+'px';$('cursorlabel').textContent=size+' px';}
canvas.addEventListener('pointerenter',()=>{inside=true;});canvas.addEventListener('pointerleave',()=>{inside=false;$('cursor').hidden=true;});
function resize(value){size=Math.max(24,Math.min(240,Math.round(value)));$('sizevalue').textContent=size+' px';showCursor();if(active){active.width=size;requestDraw();}if(sheet)requestDraw();save();}
canvas.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();if(e.shiftKey){const factor=e.deltaY<0?1.06:1/1.06;for(const s of [...strokes,...future]){s.width=Math.max(12,Math.min(420,s.width*factor));s.detail=Math.max(.3,Math.min(3,s.detail*factor));}render();save();}else resize(size+(e.deltaY<0?6:-6));},{passive:false});
$('smaller').onclick=()=>resize(size-12);$('larger').onclick=()=>resize(size+12);
function undo(){if(active)return;const g=strokes.at(-1)?.group;while(strokes.length&&strokes.at(-1).group===g)future.push(strokes.pop());sheet=false;render();save();}
$('undo').onclick=undo;$('clear').onclick=()=>{if(active)return;strokes=[];future=[];sheet=false;render();$('status').textContent='A fresh start. Make it yours.';save();};
$('fill').onclick=()=>{sheet=!sheet;render();save();$('status').textContent=sheet?'Seamless tile · Download to use in your designs':'Draw freely. Keep it unexpected.';};
$('theme').onchange=()=>{textures.clear();thumbs();render();$('status').textContent=$('theme').selectedOptions[0].text+' · Applied to your artwork';save();};
$('export').onclick=()=>{render();let output=canvas;if(sheet&&!backgroundImage){const [a,b]=pair(serial),tile=texture(brushes[selected][0],a,b,1,seed%4);output=document.createElement('canvas');output.width=output.height=1536;output.getContext('2d').drawImage(tile,0,0,1536,1536);}const a=document.createElement('a');a.download=(sheet&&!backgroundImage?'pattern-tile-':'pattern-strokes-')+$('theme').value+'.png';a.href=output.toDataURL('image/png');a.click();};
window.addEventListener('keydown',e=>{if(e.target.matches('input,select'))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();if(e.shiftKey&&future.length){const g=future.at(-1).group;while(future.length&&future.at(-1).group===g)strokes.push(future.pop());render();save();}else undo();}});
function save(){try{localStorage.setItem('pattern-strokes-paint-v1',JSON.stringify({strokes,theme:$('theme').value,size,selected,serial,seed,gesture,sheet,mix:$('mix').checked}));}catch{$('status').textContent='Autosave is full. Download PNG to keep this drawing.';}}
let restored=false;try{const data=JSON.parse(localStorage.getItem('pattern-strokes-paint-v1'));if(data&&Array.isArray(data.strokes)&&(themes[data.theme]||data.theme==='brand')&&data.strokes.every(s=>s.brush>=0&&s.brush<brushes.length&&s.points.length)){strokes=data.strokes;$('theme').value=data.theme==='brand'?'electric':data.theme;size=data.size;selected=data.selected;serial=data.serial;seed=data.seed;gesture=data.gesture;sheet=data.sheet;$('mix').checked=data.mix;restored=true;}}catch{}
$('mix').addEventListener('change',save);
thumbs();$('sizevalue').textContent=size+' px';if(restored)render();else{strokes=[];render();gesture=0;}

// Read-only state for local visual QA; production drawing uses real pointer events.
window.useUploadedBrand=(art,colors,restoring=false)=>{brandArt=art;themes.brand={colors,paper:'#fffdf8',petals:6};$('theme').value='brand';textures.clear();$('brandempty').hidden=true;thumbs();render();if(!restoring)save();};
window.drawingStudio={get strokes(){return strokes},get selected(){return selected},render};
// Background is an independent layer, persisted as a Blob rather than filling localStorage.
function backgroundStore(mode,value){return new Promise((resolve,reject)=>{const request=indexedDB.open('pattern-strokes-media',1);request.onupgradeneeded=()=>request.result.createObjectStore('images');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result,tx=db.transaction('images',mode==='get'?'readonly':'readwrite'),store=tx.objectStore('images');const operation=mode==='get'?store.get('background'):mode==='put'?store.put(value,'background'):store.delete('background');let result;operation.onsuccess=()=>result=operation.result;tx.oncomplete=()=>{db.close();resolve(result);};tx.onerror=()=>{db.close();reject(tx.error);};tx.onabort=()=>{db.close();reject(tx.error);};};});}
async function decodeBackground(blob){const url=URL.createObjectURL(blob);try{const im=new Image();im.src=url;await im.decode();const scale=Math.min(1,2048/Math.max(im.naturalWidth,im.naturalHeight)),out=document.createElement('canvas');out.width=Math.max(1,Math.round(im.naturalWidth*scale));out.height=Math.max(1,Math.round(im.naturalHeight*scale));const x=out.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(im,0,0,out.width,out.height);return out;}finally{URL.revokeObjectURL(url);}}
function backgroundControls(){$('removebackground').hidden=!backgroundImage;$('uploadbackground').textContent=backgroundImage?'Replace background':'＋ Add background';$('brandempty').classList.toggle('over-background',!!backgroundImage);render();}
$('uploadbackground').onclick=()=>$('backgroundfile').click();
$('backgroundfile').onchange=async e=>{const file=e.target.files[0];if(!file)return;const revision=++backgroundRevision;$('uploadbackground').disabled=true;try{const image=await decodeBackground(file);if(revision!==backgroundRevision)return;backgroundImage=image;backgroundControls();$('status').textContent='Background added · Draw over it';const blob=await new Promise(resolve=>image.toBlob(resolve,'image/png'));if(!blob)throw Error('Could not save this image');if(revision!==backgroundRevision)return;await backgroundStore('put',blob);}catch{if(revision===backgroundRevision)$('status').textContent=backgroundImage?'Background visible, but could not be saved for next time.':'Could not read this background. Try PNG, JPG or WebP.';}finally{$('uploadbackground').disabled=false;e.target.value='';}};
$('removebackground').onclick=async()=>{backgroundRevision++;backgroundImage=null;backgroundControls();$('status').textContent='Background removed';try{await backgroundStore('delete');}catch{$('status').textContent='Background removed for this session; saved copy could not be cleared.';}};
(async()=>{const revision=backgroundRevision;try{const blob=await backgroundStore('get');if(blob){const image=await decodeBackground(blob);if(revision===backgroundRevision){backgroundImage=image;backgroundControls();}}}catch{}})();
function brandTexture(x,kind,T,random,a,b){
 const draw=(u,v,w,idx,angle=0)=>{const m=brandArt[idx%brandArt.length],h=w*m.height/m.width,fit=Math.min(1,100/h);for(let iy=-1;iy<=1;iy++)for(let ix=-1;ix<=1;ix++){x.save();x.translate((u+ix)*T,(v+iy)*T);x.rotate(angle);x.drawImage(m,-w*fit/2,-h*fit/2,w*fit,h*fit);x.restore();}};
 if(kind==='ribbon'){x.strokeStyle=a;x.lineWidth=13;for(let j=-2;j<10;j++){x.beginPath();for(let u=-2;u<=T+2;u+=2){const v=j*48+Math.sin(u/T*Math.PI*2)*17;u===-2?x.moveTo(u,v):x.lineTo(u,v);}x.stroke();}for(let i=0;i<8;i++)draw((i*.37)%1,(i+.4)/8,55,i);}
 else if(kind==='contour'){
  // Actual alpha edges, not translucent scaled copies of the entire source rectangle.
  const m=brandArt[0],mask=document.createElement('canvas');mask.width=mask.height=192;const mx=mask.getContext('2d'),fit=Math.min(145/m.width,145/m.height);mx.drawImage(m,96-m.width*fit/2,96-m.height*fit/2,m.width*fit,m.height*fit);
  const image=mx.getImageData(0,0,192,192),original=new Uint8ClampedArray(image.data);const rgb=a.slice(1).match(/../g).map(v=>parseInt(v,16));
  for(let y=0;y<192;y++)for(let u=0;u<192;u++){const j=(y*192+u)*4;let edge=false;if(original[j+3]>110)for(const [dx,dy] of [[-2,0],[2,0],[0,-2],[0,2]]){const xx=u+dx,yy=y+dy;if(xx<0||yy<0||xx>=192||yy>=192||original[(yy*192+xx)*4+3]<110)edge=true;}image.data[j]=rgb[0];image.data[j+1]=rgb[1];image.data[j+2]=rgb[2];image.data[j+3]=edge?255:0;}
  mx.putImageData(image,0,0);const positions=[];for(let trial=0;trial<3000&&positions.length<5;trial++){const p=[random(),random()];if(positions.every(q=>Math.hypot(...p.map((v,i)=>Math.min(Math.abs(v-q[i]),1-Math.abs(v-q[i]))))>.32))positions.push(p);}for(let iy=-1;iy<=1;iy++)for(let ix=-1;ix<=1;ix++)for(const [u,v] of positions)x.drawImage(mask,(u+ix)*T-72,(v+iy)*T-72,144,144);
 }
 else if(kind==='loops'){for(let i=0;i<12;i++){const angle=i/12*Math.PI*2;draw(.5+Math.cos(angle)*.31,.5+Math.sin(angle)*.31,58,i);}draw(.5,.5,95,0);}
 else{const count=kind==='confetti'?36:kind==='bloom'?16:9,points=[],gap=.65/Math.sqrt(count);for(let trial=0;trial<3000&&points.length<count;trial++){const p=[random(),random()];if(points.every(q=>Math.hypot(...p.map((v,i)=>Math.min(Math.abs(v-q[i]),1-Math.abs(v-q[i]))))>gap))points.push(p);}points.forEach(([u,v],i)=>draw(u,v,kind==='confetti'?24+random()*16:kind==='bloom'?55+random()*20:90,i,(random()-.5)*.25));}
}
