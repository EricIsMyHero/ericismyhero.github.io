// Calendar dates are civil dates in Baku. UTC arithmetic avoids device DST changes.
(function (root) {
  'use strict';
  const day = 86400000;
  const date = ms => new Date(ms).toISOString().slice(0,10);
  const add = (d, n) => date(Date.parse(d) + n * day);
  const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Baku'}).format(new Date());
  const monday = d => add(d, -((new Date(d).getUTCDay() + 6) % 7));
  const instant = (d, time) => Date.parse(d + 'T' + time + ':00+04:00');

  function occurrences(classes, from, to) {
    const list = [];
    for (const lesson of classes) {
      if (lesson.until<from || lesson.date>to || (!lesson.repeat && lesson.date<from)) continue;
      const step = Number(lesson.repeat) || 1;
      const offset = Math.max(0,Math.ceil((Date.parse(from)-Date.parse(lesson.date))/(step*day)));
      for (let d = add(lesson.date,offset*step); d <= lesson.until && d <= to; d = add(d, step)) {
        if (d >= from && !lesson.skip.includes(d)) list.push({...lesson, date:d});
        if (!Number(lesson.repeat)) break;
      }
    }
    return list.sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start));
  }
  // The first actual class date anchors the alternating cycle, independent
  // of ISO week numbers, the device time zone and year boundaries.
  function phase(lesson, d) {
    if (lesson.repeat!==14 || !['upper','lower'].includes(lesson.weekType)) return '';
    const offset = (Date.parse(monday(d))-Date.parse(monday(lesson.date)))/(7*day);
    return offset%2===0 ? lesson.weekType : lesson.weekType==='upper' ? 'lower' : 'upper';
  }
  function cycleConflict(classes, lesson) {
    if (!phase(lesson,lesson.date)) return false;
    return classes.some(c=>phase(c,lesson.date) && monday(c.until)>=monday(lesson.date) &&
      monday(c.date)<=monday(lesson.until) && phase(c,lesson.date)!==lesson.weekType);
  }
  function agenda(classes, exams, plans, from, to) {
    const rows=occurrences(classes,from,to);
    for (const exam of exams) {
      if (exam.date<from || exam.date>to) continue;
      const plan=plans[exam.id];
      const start=plan?.time || '';
      const overlaps=!!start && rows.some(c=>!c.exam && c.date===exam.date &&
        instant(c.date,c.start)<instant(exam.date,start)+(plan.duration||60)*60000 &&
        instant(c.date,c.end)>instant(exam.date,start));
      rows.push({...exam,exam:true,start,overlaps});
    }
    return rows.sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
  }
  function upcoming(classes, now) {
    const from=date(now+4*3600000);
    let next=null;
    for (const c of classes) {
      if (c.until<from || (!c.repeat && c.date<from)) continue;
      const step=c.repeat||1;
      const offset=Math.max(0, Math.ceil((Date.parse(from)-Date.parse(c.date))/(step*day)));
      for(let d=add(c.date,offset*step);d<=c.until;d=add(d,step)){
        const at=instant(d,c.start);
        if(at>now && !c.skip.includes(d)){
          if (!next || at<next.at) next={...c,date:d,at};
          break;
        }
        if(!c.repeat) break;
      }
    }
    return next;
  }
  function classAlerts(classes, minutes, now) {
    if (![5,10,15,30,60].includes(minutes)) return [];
    const target=now+minutes*60000;
    const rows=occurrences(classes,date(now+4*3600000),date(target+4*3600000));
    return rows.flatMap(lesson=>{
      const start=instant(lesson.date,lesson.start);
      if (start<=now || start>target || target-start>=120000) return [];
      return [{lesson,key:'class-'+lesson.id+'-'+start}];
    });
  }
  function conflict(classes, lesson) {
    const events = occurrences(classes, lesson.date, lesson.until);
    return occurrences([lesson], lesson.date, lesson.until).find(a =>
      events.some(b => a.date === b.date && a.start < b.end && a.end > b.start));
  }
  function remove(classes, id, singleDate) {
    return classes.flatMap(c => {
      if (c.id !== id) return [c];
      return singleDate && c.repeat ? [{...c, skip:[...c.skip, singleDate]}] : [];
    });
  }

  // Completed sessions are fixed. A missed session stays on its day until explicit replanning.
  function allocate(plan, examDate, start) {
    const remaining = [...plan.targets];
    const blocks = [];
    const slots = Object.entries(plan.slots).sort(([a],[b]) => a.localeCompare(b));
    for (const [d, slot] of slots) {
      if (d >= examDate || !slot.done) continue;
      const parts = slot.done.map((n,i) => Math.min(n,remaining[i]));
      parts.forEach((n,i) => { remaining[i] -= n; });
      blocks.push({date:d, parts, done:true});
    }
    for (const [d, slot] of slots) {
      if (d >= examDate || d < start || slot.done) continue;
      let free = slot.minutes;
      const parts = remaining.map((n,i) => {
        const amount = Math.min(n,free);
        remaining[i] -= amount;
        free -= amount;
        return amount;
      });
      if (parts.some(Boolean)) blocks.push({date:d, parts, done:false});
    }
    return {blocks:blocks.sort((a,b) => a.date.localeCompare(b.date)), remaining};
  }

  const minute = time => Number(time.slice(0,2))*60 + Number(time.slice(3,5));
  const timeText = minutes => [Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');

  // A study day holds one session per exam. Prefer the first full gap,
  // otherwise use the longest available part of the student's window.
  function gap(start,end,limit,busy) {
    let best = null;
    for (const [a,b] of [...busy,[end,end]].sort((x,y)=>x[0]-y[0])) {
      const minutes = Math.min(limit,Math.min(a,end)-start);
      if (minutes>0 && (!best || minutes>best.minutes)) best = {at:timeText(start),minutes};
      if (minutes===limit) break;
      start = Math.max(start,b);
      if (start>=end) break;
    }
    return best;
  }

  function personalize(classes,exams,plans,now) {
    const ordered = [...exams].sort((a,b)=>a.date.localeCompare(b.date)||a.id-b.id);
    if (!ordered.some(e=>plans[e.id]?.auto)) return plans;
    const from = date(now+4*3600000);
    const through = add(from,365);
    const busy = new Map(), result = {...plans};
    function reserve(d,start,end) {
      if (!busy.has(d)) busy.set(d,[]);
      busy.get(d).push([start,end]);
    }
    for (const c of occurrences(classes,from,through)) reserve(c.date,minute(c.start),minute(c.end));
    for (const exam of ordered) {
      const plan = plans[exam.id];
      // Without a confirmed exam time, leave the whole day free.
      const at = plan?.time ? minute(plan.time) : 0;
      const end = plan?.time ? at+(plan.duration||60) : 1440;
      reserve(exam.date,at,end);
      if (end>1440) reserve(add(exam.date,1),0,end-1440);
      if (!plan) continue;
      const slots = {};
      for (const [d,slot] of Object.entries(plan.slots)) {
        if (slot.auto && !slot.done) continue;
        slots[d] = slot;
        if (d>=from && d<exam.date) {
          const start = minute(slot.at||'09:00');
          reserve(d,start,start+slot.minutes);
        }
      }
      if (plan.auto) result[exam.id] = {...plan,slots,start:from};
    }
    for (const exam of ordered) {
      const plan = result[exam.id], pref = plan?.auto;
      if (!pref || exam.date<=from) continue;
      const total = allocate(plan,exam.date,from).remaining.reduce((n,v)=>n+v,0);
      if (!total) continue;
      const choices = [];
      let capacity = 0;
      for (let d=from; d<exam.date && d<=through; d=add(d,1)) {
        if (plan.slots[d] || pref.skip.includes(d) || !pref.days.includes(new Date(d).getUTCDay())) continue;
        const taken = busy.get(d)||[];
        let start = minute(pref.from);
        if (d===from) {
          const previous = plans[exam.id].slots[d];
          // Keep today's started block available for completion until midnight.
          const begun = previous?.auto && instant(d,previous.at)<=now && minute(previous.at)>=start &&
            minute(previous.at)+previous.minutes<=minute(pref.to) &&
            !taken.some(([a,b])=>minute(previous.at)<b && minute(previous.at)+previous.minutes>a);
          const earliest = Math.ceil((now-instant(d,'00:00'))/300000)*5;
          start = begun ? minute(previous.at) : Math.max(start,earliest);
        }
        const slot = gap(start,minute(pref.to),pref.limit,taken);
        if (!slot) continue;
        choices.push({date:d,...slot});
        capacity += slot.minutes;
        if (capacity>=total) break;
      }
      // Share work across the selected days, keeping enough space for shorter gaps.
      let left = total;
      for (const [i,slot] of choices.entries()) {
        capacity -= slot.minutes;
        const minutes = Math.min(slot.minutes,Math.max(left-capacity,Math.ceil(left/(choices.length-i))));
        const at = minute(slot.at);
        plan.slots[slot.date] = {minutes,at:slot.at,auto:true};
        reserve(slot.date,at,at+minutes);
        left -= minutes;
      }
    }
    return result;
  }

  // Re-evaluate the current exam list instead of queueing timers that outlive edits.
  function due(exams, plans, now) {
    return exams.flatMap(exam => {
      const plan = plans[exam.id];
      if (!plan?.notify) return [];
      const start = instant(exam.date, plan.time);
      return plan.alarms.flatMap(hours => {
        const elapsed = now - (start - hours * 3600000);
        if (!(elapsed >= 0 && elapsed < 120000)) return [];
        return [{key:[exam.id,start,hours].join('-'), exam, hours}];
      });
    });
  }

  const stamp = ms => new Date(ms).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
  const escape = text => String(text).replace(/([\\,;])/g,'\\$1').replace(/\r\n?|\n/g,'\\n');
  function fold(line) {
    let bytes = 0, result = '';
    const encoder = new TextEncoder();
    for (const c of line) {
      const n = encoder.encode(c).length;
      if (bytes + n > 75) { result += '\r\n '; bytes = 1; }
      result += c;
      bytes += n;
    }
    return result;
  }
  function calendar(events, now = Date.now()) {
    const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//UNEC Students Hub//Planner//AZ','CALSCALE:GREGORIAN','X-WR-TIMEZONE:Asia/Baku'];
    for (const e of events) {
      lines.push('BEGIN:VEVENT','UID:'+e.id+'@unecstudentshub.com','DTSTAMP:'+stamp(now),
        'SEQUENCE:'+e.sequence,'DTSTART:'+stamp(e.start),'DTEND:'+stamp(e.end),'SUMMARY:'+escape(e.name));
      if ([5,10,15,30,60].includes(e.alertMinutes)) lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+e.alertMinutes+'M','DESCRIPTION:'+escape(e.name),'END:VALARM');
      if (e.location) lines.push('LOCATION:'+escape(e.location));
      for (const h of e.alarms || []) lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+h+'H','DESCRIPTION:'+escape(e.name),'END:VALARM');
      lines.push('END:VEVENT');
    }
    return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n');
  }
  const api = {today,add,monday,instant,occurrences,phase,cycleConflict,agenda,upcoming,classAlerts,conflict,remove,allocate,personalize,due,calendar};
  if (typeof module !== 'undefined') module.exports = api;
  else root.StudyPlanner = api;
})(typeof window === 'undefined' ? globalThis : window);
