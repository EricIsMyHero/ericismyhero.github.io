// Civil dates in Azerbaijan, independent of the visitor's timezone.
const celebrations = {
  '12-31': ['Dünya Azərbaycanlılarının|Həmrəyliyi Günü', 'World Azerbaijanis|Solidarity Day'],
  '01-01': ['Yeni il', 'New Year'],
  '03-08': ['Beynəlxalq Qadınlar Günü', "International Women's Day"],
  '03-20': ['Novruz bayramı', 'Novruz'],
  '05-09': ['Faşizm üzərində|Qələbə Günü', 'Victory over Fascism Day'],
  '05-28': ['Müstəqillik Günü', 'Independence Day'],
  '06-15': ['Milli Qurtuluş Günü', 'National Salvation Day'],
  '06-26': ['Silahlı Qüvvələr Günü', 'Armed Forces Day'],
  '09-15': ['Bilik Günü', 'Knowledge Day'],
  '09-20': ['Dövlət Suverenliyi Günü', 'State Sovereignty Day'],
  '10-05': ['Müəllimlər Günü', "Teachers’ Day"],
  '10-18': ['Müstəqilliyin|Bərpası Günü', 'Restoration of|Independence Day'],
  '11-08': ['Zəfər Günü', 'Victory Day'],
  '11-09': ['Dövlət Bayrağı Günü', 'National Flag Day'],
  '11-12': ['Konstitusiya Günü', 'Constitution Day'],
  '11-17': ['Milli Dirçəliş Günü', 'National Revival Day']
};
// Prefer announced dates over the estimated lunar calendar for each listed year.
const lunar = {
  '2026-03-20': 'ramadan', '2026-03-21': 'ramadan',
  '2026-05-27': 'sacrifice', '2026-05-28': 'sacrifice'
};
const religious = {
  ramadan: ['Ramazan bayramı','Eid al-Fitr'],
  sacrifice: ['Qurban bayramı','Eid al-Adha']
};
export function holiday(date, en = false) {
  const zone = 'Asia/Baku';
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'
  }).formatToParts(date).map(part => [part.type,part.value]));
  const day = [parts.year,parts.month,parts.day].join('-');
  const md = day.slice(5);
  const key = md === '01-02' ? '01-01' : /^03-2[0-4]$/.test(md) ? '03-20' : md;
  let festival = lunar[day];
  if (!Object.keys(lunar).some(d => d.startsWith(parts.year + '-'))) {
    const calendar = new Intl.DateTimeFormat('en-GB-u-ca-islamic-umalqura', {
      timeZone:zone,month:'numeric',day:'numeric'
    });
    if (calendar.resolvedOptions().calendar === 'islamic-umalqura') {
      const hijri = Object.fromEntries(calendar.formatToParts(date).map(part => [part.type,Number(part.value)]));
      if (hijri.month === 10 && hijri.day <= 2) festival = 'ramadan';
      if (hijri.month === 12 && [10,11].includes(hijri.day)) festival = 'sacrifice';
    }
  }
  const names = [celebrations[key], religious[festival]].filter(Boolean).map(pair => pair[+en]);
  if (!names.length) return null;
  // Some Android WebViews have limited locale data and return “M12” for dekabr.
  const months = en ? 'JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER'
    : 'YANVAR FEVRAL MART APREL MAY İYUN İYUL AVQUST SENTYABR OKTYABR NOYABR DEKABR';
  const label = Number(parts.day) + ' ' + months.split(' ')[Number(parts.month)-1];
  const year = Number(day.slice(0,4)) + (md === '12-31' ? 1 : 0);
  const wish = en ? 'Happy holidays!' : 'mübarək!';
  const cards = [[label, 'UNEC Students Hub'],[...names[0].split('|'), wish]];
  if (key === '12-31') {
    cards.push([en?'Happy New Year!':'Yeni iliniz mübarək!', String(year)]);
  } else if (key === '01-01') {
    cards[1] = [en?'Happy New Year!':'Yeni iliniz mübarək!', String(year)];
    cards.push(en ? ['May your studies bring','new discoveries!'] : ['Yeni ildə yolunuz','uğurlara açılsın!']);
  } else if (names.length > 1) {
    cards.push([names[1],wish]);
  } else {
    cards.push(en ? ['Best wishes from','UNEC Students Hub'] : ['Ən xoş arzularla,','UNEC Students Hub']);
  }
  return {day,cards};
}

export const duration = 9;
const gold = '#ffdb89';
function burst(ctx, x, y, radius, age, color) {
  if (age < 0 || age > 2) return;
  ctx.save();
  ctx.translate(x,y + 30*age*age);
  ctx.fillStyle = color;
  for (let i=0; i<88; i++) {
    const angle = i*2.4;
    const r = radius*(1-Math.exp(-2.8*age))*(.53+.47*Math.sin(i*71)**2);
    ctx.globalAlpha = (1-age/2)**2*(.65+.35*Math.cos(i+age*20));
    ctx.beginPath();
    ctx.arc(Math.cos(angle)*r, Math.sin(angle)*r, 2.6, 0, 2*Math.PI);
    ctx.fill();
  }
  ctx.restore();
}

// A transparent animated layer over the same silent Baku footage in both languages.
export function paint(ctx, cards, seconds) {
  ctx.clearRect(0,0,720,1280);
  burst(ctx,70,174,138,seconds-.2,gold);
  burst(ctx,640,768,121,seconds-2.4,'#8fefff');
  burst(ctx,640,168,157,seconds-5,gold);
  burst(ctx,66,735,110,seconds-6.9,'#a0ffda');
  const index = seconds < 2 ? 0 : seconds < 5.8 ? 1 : 2;
  const start = [0,2,5.8][index], end = [2,5.8,duration][index];
  const opacity = Math.max(0,Math.min(1,(seconds-start)/.38,(end-seconds)/.35));
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(360,543 + 17*(1-opacity));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = cards[index];
  const year = /^\d{4}$/.test(lines.at(-1));
  lines.forEach((line,i)=>{
    const last = i===lines.length-1;
    const accent = index===0 ? !last : last;
    const size = index===0 ? (last?32:76) : year && last ? 112 : accent ? 64 : 53;
    const font = accent ? 'italic bold ' : '';
    ctx.font = font + size + 'px Georgia, "DejaVu Serif", serif';
    const fit = Math.min(size, size*642/ctx.measureText(line).width);
    ctx.font = font + fit + 'px Georgia, "DejaVu Serif", serif';
    ctx.fillStyle = accent ? gold : '#f6f9ff';
    ctx.fillText(line,0,(i-(lines.length-1)/2)*(year?115:85));
  });
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = gold;
  ctx.fillRect(286,388,56,1);
  ctx.fillRect(378,388,56,1);
  ctx.translate(360,388);
  ctx.rotate(Math.PI/4);
  ctx.fillRect(-5,-5,10,10);
  ctx.restore();
}
