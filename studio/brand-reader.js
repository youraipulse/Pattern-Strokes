import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import {readPsd,initializeCanvas} from 'ag-psd';import UTIF from 'utif';import {unzipSync} from 'fflate';
pdfjs.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs';initializeCanvas((w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h}));

const make=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
async function bitmap(blob){const url=URL.createObjectURL(blob);try{const im=new Image();im.src=url;await im.decode();const width=Math.min(1600,im.naturalWidth),c=make(width,Math.max(1,Math.round(width*im.height/im.width)));if(c.height>1200){c.height=1200;c.width=Math.max(1,1200*im.width/im.height|0)}c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c;}finally{URL.revokeObjectURL(url)}}
async function parse(file){const ext=file.name.split('.').pop().toLowerCase(),buf=await file.arrayBuffer();
 if(ext==='pdf'){const task=pdfjs.getDocument({data:new Uint8Array(buf),isEvalSupported:false}),doc=await task.promise;try{const result=[];for(let i=1;i<=Math.min(doc.numPages,8);i++){const p=await doc.getPage(i),v=p.getViewport({scale:Math.min(1,700/p.getViewport({scale:1}).width)}),c=make(Math.ceil(v.width),Math.ceil(v.height));await p.render({canvasContext:c.getContext('2d'),viewport:v}).promise;result.push(c)}return result}finally{await task.destroy()}}
 if(ext==='psd'){const p=readPsd(buf,{skipLayerImageData:true,skipThumbnail:true});if(!p.canvas)throw Error('PSD needs a saved composite preview.');return[p.canvas]}
 if(ext==='tif'||ext==='tiff'){const pages=UTIF.decode(buf);UTIF.decodeImage(buf,pages[0]);const d=UTIF.toRGBA8(pages[0]),c=make(pages[0].width,pages[0].height);c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d),c.width,c.height),0,0);return[c]}
 if(ext==='docx'||ext==='pptx'){const entries=unzipSync(new Uint8Array(buf),{filter:e=>/\/(media)\//.test(e.name)&&e.originalSize<20e6});const out=[];for(const [name,data] of Object.entries(entries)){if(out.length>=12)break;if(/\.(png|jpe?g|webp|gif|svg)$/i.test(name))try{out.push(await bitmap(new Blob([data],{type:name.endsWith('.svg')?'image/svg+xml':'image/png'})))}catch{}}if(!out.length)throw Error('No supported embedded images found. Export the document as PDF.');return out}
 if(!['png','jpg','jpeg','webp','gif','avif','bmp','svg'].includes(ext))throw Error('Unsupported format. Export as PNG, SVG or PDF.');return[await bitmap(file)]}

window.readBrandFile=parse;
