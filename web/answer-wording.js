export function spokenSoundAnswer(answer){
 const clean=String(answer).replace(/^(?:that sound was|the sound was|that was|it was)\s+/i,'').trim();
 if(!clean)return 'The answer is…';
 const noArticle=/^(?:a\b|an\b|the\b|gulls\b|dolphins\b|drums\b|footsteps\b|someone\b|sleigh bells\b|tubular bells\b|bongos\b|timpani\b|ripping\b|rustling\b|turning\b|popping\b|scissors\b|brushing\b|thunder\b|rain\b|snoring\b|applause\b|fizzy water\b|inflating\b|popcorn\b|jingling\b|flushing\b)/i.test(clean);
 return 'The answer is '+(noArticle?'':/^[aeiou]/i.test(clean)?'an ':'a ')+clean;
}
