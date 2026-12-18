// Match a complete list of known player names, including speech transcripts that omit “and”.
// Unknown words or genuinely ambiguous segmentations never award points.
export function matchNameList(text,names,aliases={}){
 const normal=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const words=normal(text).replace(/^(?:it was|the names are|the matching names are) /,'').replace(/ (?:matched|please)$/,'').split(' ').filter(Boolean),choices=[];
 names.forEach((name,index)=>{for(const value of [name,...(aliases[normal(name)]||[])])choices.push({index,tokens:normal(value).split(' ')});});
 const solutions=new Map();function visit(at,picks){if(solutions.size>1)return;if(at===words.length){if(picks.length)solutions.set([...new Set(picks)].sort((a,b)=>a-b).join(','),[...new Set(picks)]);return;}if(words[at]==='and'&&picks.length&&at<words.length-1)visit(at+1,picks);for(const c of choices)if(c.tokens.every((v,i)=>v===words[at+i]))visit(at+c.tokens.length,[...picks,c.index]);}
 if(words.length<=40)visit(0,[]);return solutions.size===1?[...solutions.values()][0]:null;
}
