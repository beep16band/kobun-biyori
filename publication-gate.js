/* Publication gate v1.0 — same-origin static hosting, no external service. */
window.PublicationGate=(()=>{
  "use strict";
  const POLL_MS=30000, TIMEOUT_MS=8000, GRACE_MS=90000;
  function start({onOpen,onClosed,onUnavailable,offlineAllowed=true}={}){
    let stopped=false,busy=false,opened=false,lastOpen=0,timer=null;
    const notify=(fn,arg)=>{if(typeof fn==="function")fn(arg)};
    if(location.protocol==="file:"&&offlineAllowed){notify(onOpen);return ()=>{}}
    const endpoint=new URL("publication-status.json",location.href);
    const stop=()=>{stopped=true;clearInterval(timer);document.removeEventListener("visibilitychange",visible);window.removeEventListener("focus",check);window.removeEventListener("pageshow",check);window.removeEventListener("online",check)};
    async function check(){
      if(stopped||busy)return;
      busy=true;
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),TIMEOUT_MS);
      try{
        const url=new URL(endpoint);url.searchParams.set("_",String(Date.now()));
        const response=await fetch(url,{cache:"no-store",credentials:"same-origin",signal:controller.signal});
        if(!response.ok)throw Error("publication status HTTP "+response.status);
        const state=await response.json();
        if(stopped)return;
        if(state.state==="open"){
          lastOpen=Date.now();
          if(!opened){opened=true;notify(onOpen,state)}
        }else if(state.state==="maintenance"){
          opened=false;lastOpen=0;notify(onClosed,state);
        }else throw Error("invalid publication status");
      }catch(error){
        if(!stopped&&(!opened||Date.now()-lastOpen>=GRACE_MS)){
          opened=false;notify(onUnavailable,error);
        }
      }finally{clearTimeout(timeout);busy=false}
    }
    function visible(){if(!document.hidden)check()}
    timer=setInterval(check,POLL_MS);
    document.addEventListener("visibilitychange",visible);
    window.addEventListener("focus",check);window.addEventListener("pageshow",check);window.addEventListener("online",check);
    check();
    return stop;
  }
  return {start};
})();