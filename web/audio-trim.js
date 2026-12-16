// Remove file padding during setup/decode, never at a spoken-word boundary.
export function speechBounds(samples,rate){
 let peak=0;for(const x of samples){if(!Number.isFinite(x))throw Error('Invalid speech sample.');peak=Math.max(peak,Math.abs(x));}
 if(peak<.0001)throw Error('Speech clip is silent.');
 const frame=Math.max(1,Math.round(rate*.005)),threshold=Math.max(.00015,peak*.012);
 let first=-1,last=-1;
 for(let at=0;at<samples.length;at+=frame){let energy=0;const end=Math.min(at+frame,samples.length);for(let i=at;i<end;i++)energy+=samples[i]*samples[i];if(Math.sqrt(energy/(end-at))>threshold){if(first<0)first=at;last=end;}}
 if(first<0)throw Error('Speech clip contains no audible speech.');
 return {start:Math.max(0,first-Math.round(rate*.012)),end:Math.min(samples.length,last+Math.round(rate*.025))};
}
export function trimmedSpeech(samples,rate){
 const {start,end}=speechBounds(samples,rate),out=samples.slice(start,end),fade=Math.min(Math.round(rate*.006),Math.floor(out.length/2));
 for(let i=0;i<fade;i++){out[i]*=i/fade;out[out.length-1-i]*=i/fade;}return out;
}
