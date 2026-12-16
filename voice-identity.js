/* Local speaker similarity check for Layla. Raw recordings stay in this browser. */
(function(){
 'use strict';
 const MODEL_URL='https://huggingface.co/Pawls2theWall/equivl-ecapa-voxceleb-onnx/resolve/main/model_fp16.onnx';
 let sessionPromise=null, refPromise=null, refVector=null, pending=[], pendingLength=0, checking=false, lastCheck=0, lowScoreCount=0, verificationState=null, manuallyDisabled=false;
 function publishVerification(value){if(verificationState===value)return;verificationState=value;window.dispatchEvent(new CustomEvent('layla-voice-verification',{detail:{verified:value}}));}
 function status(t){if(manuallyDisabled||!recognitionEnabled())return;const el=document.getElementById('status');if(el)el.textContent=t;}
 function db(){return new Promise((resolve,reject)=>{const q=indexedDB.open('laylaVoiceSamples',1);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});}
 async function samples(){const d=await db();return new Promise((resolve,reject)=>{const q=d.transaction('samples','readonly').objectStore('samples').getAll();q.onsuccess=()=>resolve(q.result||[]);q.onerror=()=>reject(q.error);});}
 async function model(){
  if(!window.ort)throw new Error('تعذر تحميل محرك البصمة الصوتية');
  if(!sessionPromise){ort.env.wasm.numThreads=1;ort.env.wasm.simd=true;sessionPromise=ort.InferenceSession.create(MODEL_URL,{executionProviders:['wasm'],graphOptimizationLevel:'all'});}
  return sessionPromise;
 }
 function resample(x,from,to){
  if(from===to)return x;
  const n=Math.floor(x.length*to/from),y=new Float32Array(n),ratio=from/to;
  for(let i=0;i<n;i++){const p=i*ratio,a=Math.floor(p),f=p-a;y[i]=(x[a]||0)*(1-f)+(x[Math.min(a+1,x.length-1)]||0)*f;}
  return y;
 }
 async function blobToPcm(blob){
  const C=window.AudioContext||window.webkitAudioContext,ctx=new C();
  try{const b=await blob.arrayBuffer(),decoded=await ctx.decodeAudioData(b.slice(0));let x=decoded.getChannelData(0);return resample(new Float32Array(x),decoded.sampleRate,16000);}
  finally{await ctx.close().catch(()=>{});}
 }
 function cosine(a,b){let dot=0,aa=0,bb=0;for(let i=0;i<a.length;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}return dot/(Math.sqrt(aa*bb)||1);}
 async function embed(pcm){
  if(!pcm||pcm.length<16000*1.5)throw new Error('العينة الصوتية قصيرة؛ تحدث لمدة ثانيتين على الأقل');
  const s=await model(),name=s.inputNames[0],tensor=new ort.Tensor('float32',pcm,[1,pcm.length]);
  const out=await s.run({[name]:tensor}),v=out.embedding||out.embeddings||out[s.outputNames[0]];
  if(!v||!v.data)throw new Error('صيغة خرج نموذج البصمة غير متوقعة');
  const arr=new Float32Array(v.data),norm=Math.sqrt(arr.reduce((z,n)=>z+n*n,0))||1;
  for(let i=0;i<arr.length;i++)arr[i]/=norm;
  return arr;
 }
 async function reference(){
  if(refVector)return refVector;
  if(refPromise)return refPromise;
  refPromise=(async()=>{
   const clips=await samples();if(!clips.length)throw new Error('سجّل بصمتك أولاً من نافذة بصمة صوتي');
   status('أحمّل نموذج التعرف الصوتي لأول مرة… قد يستغرق ذلك بعض الوقت');
   const vectors=[];
   for(const clip of clips){try{const pcm=await blobToPcm(clip);if(pcm.length>=24000)vectors.push(await embed(pcm));}catch(e){console.warn('voice sample skipped',e);}}
   if(!vectors.length)throw new Error('العينات المحفوظة غير كافية؛ أعد تسجيل 3 عبارات على الأقل');
   const avg=new Float32Array(vectors[0].length);
   vectors.forEach(v=>v.forEach((n,i)=>avg[i]+=n/vectors.length));
   const norm=Math.sqrt(avg.reduce((z,n)=>z+n*n,0))||1;for(let i=0;i<avg.length;i++)avg[i]/=norm;
   refVector=avg;localStorage.setItem('laylaVoiceReferenceReady','true');return avg;
  })().finally(()=>{refPromise=null;});
  return refPromise;
 }
 async function compare(pcm){
  if(checking)return;checking=true;
  try{
   const ref=await reference(),v=await embed(pcm);
   if(!recognitionEnabled())return;
   const score=cosine(ref,v);
   const percent=Math.max(0,Math.min(100,Math.round(score*100)));
   if(score>=0.68){
    lowScoreCount=0;
    publishVerification(true);
    status('🎙 تم التعرف على صوت سعد — '+percent+'٪. المحادثة مستمرة.');
   }else{
    lowScoreCount++;
    status('🔎 لم أتعرف على الصوت بعد ('+percent+'٪). أواصل الفحص والاستماع دون إنهاء الجلسة.');
    if(lowScoreCount>=2)publishVerification(false);
   }
  }catch(e){
   status('تعذر فحص البصمة الصوتية: '+(e.message||e));
   window.dispatchEvent(new CustomEvent('layla-voice-verification-error',{detail:{message:e.message||String(e)}}));
  }
  finally{checking=false;}
 }
 function recognitionEnabled(){
  const guard=localStorage.getItem('laylaVoiceGuardEnabled');
  if(guard!==null)return guard==='true';
  return localStorage.getItem('laylaVoiceSamplesEnabled')==='true';
 }
 function observe(chunk,sampleRate){
  if(manuallyDisabled||!recognitionEnabled())return;
  if(window.__laylaVoiceWarningSpeaking)return;
  if(localStorage.getItem('laylaVoiceSamplesEnabled')!=='true')return;
  const copy=new Float32Array(chunk);pending.push(copy);pendingLength+=copy.length;
  if(pendingLength>=sampleRate*5&&!checking&&Date.now()-lastCheck>=5000){
   const joined=new Float32Array(pendingLength);let off=0;pending.forEach(a=>{joined.set(a,off);off+=a.length;});
   pending=[];pendingLength=0;lastCheck=Date.now();compare(resample(joined,sampleRate,16000));
  }
 }
 window.LaylaVoiceIdentity={
  observe,
  isVerified:function(){return verificationState===true;},
  disable:function(){
   manuallyDisabled=true;pending=[];pendingLength=0;lowScoreCount=0;lastCheck=0;
   verificationState=true;
  },
  reset:function(){
   manuallyDisabled=false;refVector=null;refPromise=null;pending=[];pendingLength=0;lowScoreCount=0;lastCheck=0;
   publishVerification(null);
  }
 };
})();