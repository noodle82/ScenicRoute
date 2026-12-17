export function speechRMS(samples,rate){
 let peak=0;for(const value of samples)peak=Math.max(peak,Math.abs(value));
 const size=Math.max(1,Math.round(rate*.02));let energy=0,count=0;
 for(let at=0;at<samples.length;at+=size){let sum=0;const end=Math.min(at+size,samples.length);for(let i=at;i<end;i++)sum+=samples[i]*samples[i];
  if(Math.sqrt(sum/(end-at))>peak*.04){energy+=sum;count+=end-at;}
 }
 return count?Math.sqrt(energy/count):0;
}
export function matchedSpeech(samples,rate,target){
 const rms=speechRMS(samples,rate);if(!rms||!Number.isFinite(target)||target<=0)throw Error('Cannot match silent speech.');
 const gain=Math.max(.2,Math.min(6,target/rms));
 return Float32Array.from(samples,value=>{const x=value*gain,a=Math.abs(x);return a<=.9?x:Math.sign(x)*(.9+.08*Math.tanh((a-.9)/.08));});
}
