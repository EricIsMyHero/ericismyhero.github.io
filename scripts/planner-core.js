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
      const step = Number(lesson.repeat) || 1;
      for (let d = lesson.date; d <= lesson.until && d <= to; d = add(d, step)) {
        if (d >= from && !lesson.skip.includes(d)) list.push({...lesson, date:d});
        if (!Number(lesson.repeat)) break;
      }
    }
    return list.sort((a,b) => (a.date+a.start).localeCompare(b.date+b.start));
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
      if (e.location) lines.push('LOCATION:'+escape(e.location));
      for (const h of e.alarms || []) lines.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+h+'H','DESCRIPTION:'+escape(e.name),'END:VALARM');
      lines.push('END:VEVENT');
    }
    return [...lines,'END:VCALENDAR',''].map(fold).join('\r\n');
  }
  const api = {today,add,monday,instant,occurrences,conflict,remove,allocate,due,calendar};
  if (typeof module !== 'undefined') module.exports = api;
  else root.StudyPlanner = api;
})(typeof window === 'undefined' ? globalThis : window);
