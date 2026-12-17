// Prefer a complete recording sequence over a greedy prefix that strands words.
export function recordedParts(text,catalogue,normal,fallback){
 const words=normal(text).split(' ').filter(Boolean),numbers=['zero','one','two','three','four','five','six','seven','eight','nine','ten'];
 const asset=key=>catalogue[key.replace(/\b\d{1,2}\b/g,n=>numbers[Number(n)]||n)]||catalogue[key];
 const lengths=[...new Set(Object.keys(catalogue).map(key=>key.split(' ').length))].sort((a,b)=>b-a),memo=new Map();
 function cover(at){
  if(at===words.length)return [];
  if(memo.has(at))return memo.get(at);
  let best=null;
  for(const length of lengths){if(at+length>words.length)continue;const key=words.slice(at,at+length).join(' '),url=asset(key);if(!url)continue;
   const rest=cover(at+length);if(rest&&(!best||rest.length+1<best.length))best=[{text:key,url},...rest];
  }
  memo.set(at,best);return best;
 }
 return cover(0)||fallback(text);
}
