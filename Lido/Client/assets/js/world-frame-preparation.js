let worker=null,sequence=0;const pending=new Map();
export function canPrepareFramesOffThread(){return typeof Worker!=='undefined'&&typeof OffscreenCanvas!=='undefined'&&typeof createImageBitmap!=='undefined';}
/** Acknowledgements bound transferred buffers while the shared GPU queue uploads them. */
export function prepareFramesOffThread(input,frame,metadata=()=>{}){
 if(!worker){worker=new Worker(new URL('./world-frame-worker.js?v=2',import.meta.url),{type:'module'});
  worker.onmessage=e=>{const m=e.data,job=pending.get(m.id);if(!job)return;
   if(m.type==='metadata'){job.metadata(m.effect);return;}
   if(m.type==='frame'){Promise.resolve().then(()=>job.frame(m)).then(()=>worker?.postMessage({type:'ack',token:m.token}),e=>worker?.postMessage({type:'ack',token:m.token,error:e.message}));return;}
   pending.delete(m.id);m.type==='done'?job.resolve():job.reject(new Error(m.error||'No se pudo preparar el atlas.'));
  };
  worker.onerror=()=>{for(const job of pending.values())job.reject(new Error('No se pudo iniciar la preparación gráfica.'));pending.clear();worker.terminate();worker=null;};
  window.addEventListener('pagehide',()=>{worker?.terminate();worker=null;for(const job of pending.values())job.reject(new Error('El cliente se cerró.'));pending.clear();},{once:true});
 }
 const id=++sequence;return new Promise((resolve,reject)=>{pending.set(id,{frame,metadata,resolve,reject});worker.postMessage({...input,id});});
}
