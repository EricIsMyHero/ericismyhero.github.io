// Choose only local artwork. The Telegram caption can be longer than its card excerpt.
(function (U) {
  'use strict';
  const covers = new Map([
    ['update', 'update'], ['announcement', 'announcement'], ['event', 'event'],
    ['game', 'games'], ['games', 'games'], ['oyun', 'games'],
    ['pdf', 'pdf'],
    ['sneekpeek', 'sneakpeek'], ['sneakpeek', 'sneakpeek'], ['teaser', 'sneakpeek'],
    ['maintenance', 'maintenance'], ['texniki', 'maintenance'],
    ['quiz', 'quiz'], ['test', 'quiz'],
    ['plus', 'plus'], ['endirim', 'plus']
  ]);

  U.newsCover = function ({ text, fullText }) {
    // Match complete tags, not URL fragments, partial words or a truncated hashtag.
    const caption = fullText || text;
    for (const [, name] of caption.matchAll(/(?:^|[\s([{«“‘,;:!])#([\p{L}\p{M}\p{N}_]+)/gu)) {
      const cover = covers.get(name.toLowerCase());
      if (cover) return cover;
    }

    // Preserve the existing artwork for posts published before tags were introduced.
    const body = text.split('\n\n').slice(1).join(' ');
    if (/^Oyunlar|oyunlar bölməsi/i.test(body) && !body.includes('Elektron-Test')) return 'games';
    if (/Tələbə\+|endirim/i.test(body)) return 'plus';
    return 'quiz';
  };
})(window.UNEC);
