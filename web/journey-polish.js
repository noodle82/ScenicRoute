export const POLISH_LINES={
 wrongIntro:'Wrong Answers Only. We’re going from oldest to youngest. I’ll ask each of you the same question. You have seven seconds to give me a wonderfully wrong answer.',
 riddleIntro:'I’ll read each riddle twice. You have fifteen seconds to work it out together. Then I’ll read it again and reveal the answer.',
 matchIntro:'Great Minds. Think of an answer to my category and keep it secret. After three, everybody says it together. Everyone who matches at least one other person gets a point. Then tell me all the matching names.',
 storyIntro:'Pass the Story. I’ll start the story. Then go round the car, adding one sentence each. When everyone has had a turn, go round again. Keep passing the story until I give you the ending. Let’s see where this goes.',
 debateIntro:'Would You Rather. Choose one of my two options, then go round the car and explain why you chose it. You have twenty seconds. No points, just some highly questionable decisions.',
 debateReminder:'Choose your answer, then tell the car why. That’s where the fun is.',
 debateReactions:['Well, that should make the next family meeting interesting.','Splendid. We’ve settled absolutely nothing, but we’ve done it with conviction.','I’m leaving that one out of the holiday diary. On we go.','Right. Let’s move on before somebody changes their mind.','A car full of opinions. Just as I suspected.'],
 revealPrefixes:['The answer is','And the answer was, of course,','Mystery solved. The answer is','Did you get it? The answer is'],
 winnerCheers:['Give our champion a proper round of applause! A magnificent performance.','A big cheer for our winner! The Scenic Route crown is yours.','Let’s hear it for our champion! Bragging rights all the way home.'],
 tieCheer:'A round of applause for our joint champions! Sharing the crown. Very civilised.',
 closing:'Did you enjoy that? Fancy another adventure? Tap Play again for another journey with these players, or Create new journey to plan something different. I’ll be right here. There’s always time for the scenic route.'
};
export function naturalNames(names){return names.length<3?names.join(' and '):names.slice(0,-1).join(', ')+' and '+names.at(-1);}
// Preserve a deliberate beat even though recording-edge silence is trimmed.
export function narrationSteps(text){
 const defend=String(text).match(/^(.*?Defend this\.)\s+(.+)$/s);
 if(defend)return [defend[1],450,defend[2]];
 // Keep the complete reveal in one composition: some answer clips include their
 // article and others rely on the lead-in's article. Splitting at a word can
 // strand either kind. The beat goes before the complete recorded phrase.
 if(/^(?:The answer is|And the answer was, of course,|Mystery solved\.|Did you get it\?)/.test(text))return [250,text];
 const riddle=String(text).match(/^(.*?[?.])\s+(The answer is .+)$/s);
 if(riddle)return [riddle[1],400,riddle[2]];
 return [text];
}
