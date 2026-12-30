/* Publication gate v1.1 — JST nightly access restriction. */
window.PublicationGate=(()=>{
  "use strict";
  const POLL_MS=30000, TIMEOUT_MS=8000, GRACE_MS=90000;
  let currentClock=()=>Date.now();
  // Fixed JST (UTC+09:00; no daylight saving time).
  const curfewAt=ms=>{
    const hour=new Date(ms+9*3600000).getUTCHours();
    return hour>=23||hour<8;
  };
  function start({onOpen,onClosed,onUnavailable,offlineAllowed=true}={}){
    let stopped=false,busy=false,opened=false,lastOpen=null,timer=null,clockTimer=null;
    let state=null,serverEpoch=null,serverTick=0,lastReason=null;
    const notify=(fn,arg)=>{if(typeof fn==="function")fn(arg)};
    if(location.protocol==="file:"&&offlineAllowed){notify(onOpen);return ()=>{}}
    const endpoint=new URL("publication-status.json",location.href);
    const now=()=>serverEpoch===null?Date.now():serverEpoch+(performance.now()-serverTick);
    currentClock=now;
    function close(reason,value={}){
      opened=false;if(reason!=="night")lastOpen=null;
      if(lastReason===reason)return;
      lastReason=reason;
      if(reason==="connection")notify(onUnavailable,value);
      else notify(onClosed,{...value,reason});
    }
    function enforce(){
      if(stopped)return;
      if(state?.state==="maintenance")close("maintenance",state);
      else if(curfewAt(now()))close("night",state||{});
      else if(state?.state==="open"&&lastOpen!==null&&performance.now()-lastOpen<GRACE_MS){
        if(!opened){opened=true;lastReason=null;notify(onOpen,state)}
      }else if(opened||lastReason==="night")close("connection");
    }
    const stop=()=>{stopped=true;clearInterval(timer);clearInterval(clockTimer);document.removeEventListener("visibilitychange",visible);window.removeEventListener("focus",check);window.removeEventListener("pageshow",check);window.removeEventListener("online",check)};
    async function check(){
      if(stopped)return;
      enforce();
      if(busy)return;
      busy=true;
      const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),TIMEOUT_MS);
      try{
        const url=new URL(endpoint);url.searchParams.set("_",String(Date.now()));
        const response=await fetch(url,{cache:"no-store",credentials:"same-origin",signal:controller.signal});
        if(!response.ok)throw Error("publication status HTTP "+response.status);
        const value=await response.json();
        if(stopped)return;
        if(!["open","maintenance"].includes(value.state))throw Error("invalid publication status");
        const date=Date.parse(response.headers.get("Date")||"");
        if(Number.isFinite(date)){serverEpoch=date;serverTick=performance.now()}
        state=value;
        if(state.state==="open")lastOpen=performance.now();
        enforce();
      }catch(error){
        if(!stopped){
          if(state?.state==="maintenance"||curfewAt(now()))enforce();
          else if(!opened||lastOpen===null||performance.now()-lastOpen>=GRACE_MS)close("connection",error);
        }
      }finally{clearTimeout(timeout);busy=false}
    }
    function visible(){if(!document.hidden)check()}
    timer=setInterval(check,POLL_MS);
    clockTimer=setInterval(enforce,1000);
    document.addEventListener("visibilitychange",visible);
    window.addEventListener("focus",check);
    window.addEventListener("pageshow",check);
    window.addEventListener("online",check);
    check();
    return stop;
  }
  return {start,now:()=>currentClock()};
})();
