/** rAF is suspended in hidden tabs. Drive native initialization until room ready. */
export function keepLoadingInBackground(nitro){
 let stopped=false,last=0;
 function tick(){
  if(stopped||!document.hidden)return;
  const n=nitro(),time=performance.now();if(time-last<90)return;last=time;
  // Texture loading, socket messages and native room initialization subscribe to
  // this ticker. Running it here is limited to boot; gameplay keeps its normal rAF.
  const ticker=n?.application?.ticker;
  if(ticker?.started)ticker.update(time);
 }
 const timer=setInterval(tick,100);document.addEventListener('visibilitychange',tick);
 const stop=()=>{if(stopped)return;stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',tick);};
 window.addEventListener('pagehide',stop,{once:true});return stop;
}
