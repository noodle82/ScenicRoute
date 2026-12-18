export function pendingNotice(run){return run?.spotEnabled?(run.spotNotice||(!run.spotIntroduced?run.spotIntroText:'')||''):'';}
export function speechTicket(run,text,token){return{run,text,token,serial:run?.serial,intro:run?.spotIntroText};}
export function completeIntroduction(ticket,currentRun,{played,token}){
 if(!played||!currentRun||currentRun!==ticket.run||currentRun.paused||currentRun.serial!==ticket.serial||token!==ticket.token||!currentRun.spotEnabled||currentRun.spotIntroduced||!ticket.intro||!String(ticket.text).includes(ticket.intro))return false;
 currentRun.spotIntroduced=true;return true;
}
