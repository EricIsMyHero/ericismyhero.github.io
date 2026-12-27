// Public quiz mistakes only. A changed question or correct answer gets a new identity.
(function(root){
  'use strict';
  function collect(cards,state,source,code,today){
    if (!source || source.private || !source.url.startsWith('https://') ||
        source.url!==state.selectedFile || source.subject!==state.selectedSubject) return {cards,added:0,skipped:0};
    const ids=new Set(cards.map(c=>c.id)), fresh=[];
    const subject=source.subject.slice(0,256);
    let skipped=0;
    state.currentQuiz.forEach((q,i)=>{
      if(state.userAnswers[i]===q.answer || !q.sources?.some(r=>r.url===source.url))return;
      const id='quiz:'+JSON.stringify([subject,code(q)]);
      const front=q.question.trim(), back=q.options[q.answer]?.trim();
      if(ids.has(id)||cards.some(c=>c.front===front && c.back===back && c.subject===subject))return;
      if(!front || !back || front.length>1500 || back.length>1500 || cards.length+fresh.length>=500){skipped++;return;}
      ids.add(id);
      fresh.push({id,subject,front,back,due:today,stage:0});
    });
    return {cards:fresh.concat(cards),added:fresh.length,skipped};
  }
  function review(card,known,day){
    // Early practice can reset a missed card, but cannot fast-forward its interval.
    const stage=known ? (card.due>day ? card.stage : Math.min(3,card.stage+1)) : 0;
    const due=known && card.due>day ? card.due :
      new Date(Date.parse(day)+[1,1,3,7][stage]*86400000).toISOString().slice(0,10);
    return {...card,stage,due,reviewed:day};
  }
  const api={collect,review};
  if(typeof module!=='undefined')module.exports=api;
  else root.UNECFlashcards=api;
})(typeof window==='undefined'?globalThis:window);
