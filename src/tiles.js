/* Original artwork for a 112-tile set. Every face is a standalone SVG. */
(() => {
  'use strict';
  const ink = '#142746', red = '#c42226', jade = '#02745a', blue = '#164590';
  const wine = '#9a101d', light = '#fff6d9', gold = '#efb458';
  function path(fill, d) { return '<path fill="'+fill+'" d="'+d+'"/>'; }
  function group(transform, body) { return '<g transform="'+transform+'">'+body+'</g>'; }
  function disk(r, color) { return '<circle r="'+r+'" fill="'+color+'"/>'; }
  const face = body => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 72 96" width="100%" height="100%" aria-hidden="true" focusable="false">'+body+'</svg>';
  // Brush lettering: the broad, slightly raised right end is shared by the horizontals.
  const numerals = [
    'M8 22Q15 23 42 19L55 17Q62 18 64 23Q64 26 60 26C44 25 28 27 16 30Q10 29 8 22Z',
    'M17 11Q26 12 46 8Q53 7 56 12Q57 14 52 15L24 18Q19 17 17 11ZM7 31Q21 32 51 28Q59 27 64 33Q65 36 61 36Q34 34 15 39Q10 39 7 31Z',
    'M14 8Q24 9 48 5Q56 5 57 10Q57 11 53 12L21 14Q16 13 14 8ZM19 20Q28 21 45 18Q51 18 53 22Q53 24 49 24L26 26Q21 26 19 20ZM7 33Q14 34 53 30Q60 29 64 35Q65 38 61 38Q38 36 15 40Q9 39 7 33Z',
    'M9 10L16 11Q45 8 52 6Q55 5 61 10Q63 11 61 15L57 35Q55 40 52 40L49 36L21 38Q19 42 16 39Q14 36 14 32Q13 18 9 10ZM18 15L21 33L50 31L53 12Z',
    'M14 8Q24 9 47 5Q54 5 56 10Q56 12 52 12L21 14Q16 13 14 8ZM29 11L38 10L29 35L22 36ZM13 21Q36 19 46 17Q49 16 54 20L51 34L43 35L45 23L20 26Q15 26 13 21ZM6 34Q14 35 54 31Q61 31 65 36Q66 39 61 39Q34 37 14 41Q8 40 6 34Z',
    'M28 5Q39 5 41 10Q42 16 37 16Q34 15 28 5ZM8 17Q21 18 52 14Q59 14 63 19Q64 22 59 22Q34 21 16 24Q11 23 8 17ZM25 24Q31 25 32 29Q24 38 11 41Q20 33 25 24ZM40 25Q53 27 58 34Q60 42 54 40Q50 38 40 25Z',
    'M7 21Q11 22 51 13Q58 11 62 16Q63 19 60 19Q46 19 15 27Q10 27 7 21ZM22 6Q26 4 34 8Q31 20 33 30Q34 35 49 32Q53 31 54 23L59 34Q61 41 40 40Q25 40 25 31Q26 11 22 6Z',
    'M22 12Q28 11 32 17Q26 34 7 40Q20 26 22 12ZM34 7Q39 5 43 7Q48 22 65 33L65 35L52 37Q45 33 39 14Q38 10 34 7Z',
    'M26 5Q30 3 36 7Q35 33 9 41Q27 26 26 5ZM10 17Q17 18 44 12Q47 11 53 16Q49 23 49 30Q48 35 56 33Q58 32 59 24L64 34Q66 40 53 40Q40 40 41 31L43 19L17 23Q12 23 10 17Z'
  ];
  // The counter of 四 is a separate knockout to keep its two inner strokes sharp.
  const four = '<path fill="'+ink+'" fill-rule="evenodd" d="'+numerals[3]+'"/>'+path(ink,'M27 13L34 13Q34 26 21 31Q26 23 27 13ZM37 12L43 11L43 22Q44 24 51 23L50 28Q35 31 37 22Z');
  const myriad = group('translate(0 1.25) scale(1 .973)',path(red,
    'M9 48Q16 49 53 46Q60 45 63 49Q63 51 60 51L16 53Q11 53 9 48Z'+
    'M20 44Q23 42 29 44L31 54L25 55ZM43 43Q48 41 52 44L46 54L40 54Z'+
    'M15 55L23 56L26 71L19 72ZM20 56L51 54Q55 54 57 57L53 71L46 71L49 58L20 60Z'+
    'M20 62L51 61L51 64L21 66ZM21 68L51 67L51 71L22 72Z'+
    'M32 58L39 57L38 83L32 83Z'+
    'M11 74Q14 73 19 75L19 89Q16 95 13 90ZM16 74L54 72Q58 71 61 75L59 88Q58 92 54 92L47 87L52 86L53 76L17 78Z'+
    'M21 82L43 80L46 84L26 87Q23 87 21 82Z') + path(red,'M41 78L44 85Q49 88 49 83Q48 78 41 78Z'));
  const characters = numerals.map((n,i) => face(group('translate(0 .6) scale(1 .925)',i===3 ? four : path(ink,n)) + myriad));
  const dragon = face(
    path(wine,'M6 28L15 30L12 32L21 57Q20 64 16 65Q11 66 11 59ZM55 23L67 30L60 57Q58 62 54 63L49 59L19 62L19 55L52 54L59 32Z')+
    path(red,'M5 26Q10 24 18 29L21 54Q22 63 17 64Q13 64 12 58Q10 39 5 26ZM13 28Q36 26 52 22Q56 20 60 23L66 28Q68 30 65 34L60 55Q57 65 52 60L49 56Q53 50 54 32Q37 33 15 37ZM16 53L53 50L55 58Q37 57 18 61Z')+
    path(wine,'M30 10Q37 7 43 13Q40 46 40 75Q39 87 35 91Q32 91 32 83Z')+
    path('#d52625','M25 7Q29 3 36 6Q45 9 43 13Q41 22 40 58Q40 82 35 90Q32 91 31 83Q30 72 31 37Q32 13 25 7Z')+
    path('#ef5033','M28 7Q33 6 40 10L38 11Q34 8 28 7ZM17 29L30 28L19 31ZM43 26L54 23L51 25L43 27ZM32 38L33 34L32 66Z')
  );
  // Roundels: a carved outer rim, a sliver of ivory, a tiny blossom at the centre.
  function radial(count, shape) {
    return Array.from({length:count},(_,i) => group('rotate('+(360*i/count)+')',shape)).join('');
  }
  function pip(x,y,r,color) {
    const accent = color===jade ? '#0c9170' : color===blue ? '#265ba7' : '#da342e';
    const ornament = r>12 ? radial(6, path(light,'M0 -5.7Q1.85 -4.4 0 -2Q-1.85 -4.4 0 -5.7Z')) : disk(2.35,light);
    return group('translate('+x+' '+y+') scale('+(r/10)+')',
      disk(10,color) + disk(7.7,light) + disk(6.35,color) + path(accent,'M-5 0A5 5 0 0 1 5 0Z') + ornament);
  }
  const flower = face(group('translate(36 48)',
    disk(31,blue)+disk(28.6,light)+disk(27.3,jade)+
    radial(12, path(light,'M0 -25Q6 -21 3 -17L0 -13L-3 -17Q-6 -21 0 -25Z')+path(blue,'M0 -23Q4 -20 0 -16Q-4 -20 0 -23Z'))+
    disk(14,light)+disk(12.3,red)+radial(8,path(light,'M0 -10Q3 -8 0 -4Q-3 -8 0 -10Z'))+disk(3.25,gold)
  ));
  const pairs = (y,r,c,x=19) => pip(x,y,r,c)+pip(72-x,y,r,c);
  const triple = (y,c) => [14,36,58].map(x=>pip(x,y,9.8,c)).join('');
  const wheels = [flower,
    face(pip(36,26,19,jade)+pip(36,70,19,blue)),
    face(pip(19,20,14.4,jade)+pip(36,48,14.4,red)+pip(53,76,14.4,blue)),
    face(pip(19,26,14.5,blue)+pip(53,26,14.5,jade)+pip(19,70,14.5,jade)+pip(53,70,14.5,blue)),
    face(pairs(20,14,blue)+pip(36,48,14.5,red)+pairs(76,14,blue)),
    face(pairs(19,12.6,jade,20)+pairs(48,12.6,red,20)+pairs(77,12.6,red,20)),
    face(pip(14,15,9.5,jade)+pip(36,24,9.5,jade)+pip(58,33,9.5,jade)+pairs(55,11,red,20)+pairs(80,11,red,20)),
    face([15,37,59,81].map(y=>pairs(y,9.8,blue,21)).join('')),
    face(triple(19,jade)+triple(48,red)+triple(77,blue))
  ];
  // The sparrow on the ace. Curved emerald wing, indigo pinions, red comb and feet.
  const sparrow = face(
    path(red,'M24 22Q24 12 16 9Q17 5 21 7Q26 9 26 20Q26 8 30 5Q35 3 35 9Q30 10 28 20Q31 10 39 11Q43 14 40 16Q35 14 29 22Z')+
    path(blue,'M17 26Q10 26 4 34L19 31Z')+
    path(red,'M31 66L38 78L51 81L39 82L46 87L34 84L25 87L33 80L25 68ZM19 63L23 75L12 80L18 80L13 85L24 79L30 80L23 64Z')+
    path(blue,'M38 63Q54 49 64 18Q66 39 55 58Q64 49 68 38Q67 55 56 68L42 74Z')+
    path(jade,'M15 29Q17 16 28 18Q41 19 38 36C37 44 44 48 57 50L48 69Q35 77 23 70Q2 61 16 44Q23 35 15 29Z')+
    path(light,'M15 29Q19 16 29 23Q32 31 19 31Q29 38 20 47Q11 60 27 69Q7 61 18 45Q24 35 15 29Z')+
    path(red,'M17 28Q23 19 28 26Q23 31 17 28Z')+
    group('translate(23.5 26.2)',disk(2.2,ink)+group('translate(-.5 -.7)',disk(.7,light)))+
    path(blue,'M30 25Q38 26 36 38L34 34L32 39L31 33L28 35Z')+
    path(light,'M27 32Q30 35 29 40L27 38L24 42Q27 37 27 32ZM36 40Q40 47 42 47Q60 39 61 21Q65 42 56 55L46 67Q18 68 22 50Q25 43 36 40Z')+
    path(jade,'M24 52Q28 41 41 45Q53 46 60 28Q60 54 36 56Q30 58 24 52Z')+
    path(blue,'M25 56Q44 64 61 40Q57 60 38 63Q29 63 25 56Z')+
    path(red,'M26 51Q32 43 42 48Q32 56 26 51Z')+
    path(gold,'M28 51L37 48L34 51Z')+
    path(light,'M39 50Q50 47 57 37Q53 48 39 52ZM32 65Q53 62 65 49Q57 65 43 67Z')+
    path(jade,'M35 67Q53 65 65 55Q60 68 43 71L63 78Q60 83 42 74Z')+
    path(blue,'M42 70Q59 74 63 88Q52 88 42 70Z')
  );
  function bamboo(x,y,h,color=jade,angle=0) {
    const shadow = color===jade ? '#005540' : color===blue ? '#123470' : wine;
    return group('translate('+x+' '+y+') rotate('+angle+') scale('+(h/32)+')',
      path(shadow,'M-6 -12H6V12H-6Z')+
      path(color,'M-5 -15H5V15H-5ZM-7 -14Q0 -18 7 -14V-10Q0 -12 -7 -10ZM-7 -2Q0 -4 7 -2V2Q0 4 -7 2ZM-7 10Q0 12 7 10V14Q0 18 -7 14Z')+
      path(light,'M-3 -11L-1 -11V-3H-3ZM-3 3H-1V11H-3ZM-6 -13Q0 -16 6 -13Q0 -14 -6 -13ZM-6 0Q0 -2 6 0Q0 -0.5 -6 0Z')
    );
  }
  const duo = (y,h,c=jade,x=20) => bamboo(x,y,h,c)+bamboo(72-x,y,h,c);
  const row = (y,h,c=jade,m=c) => bamboo(14,y,h,c)+bamboo(36,y,h,m)+bamboo(58,y,h,c);
  const chevrons = [12,28,44,60].map((x,i)=>{
    const tilt = i%2?-12:12;
    return group('translate('+x+' 28) rotate('+tilt+') scale(.55 1)',bamboo(0,0,32))+
      group('translate('+x+' 68) rotate('+(-tilt)+') scale(.55 1)',bamboo(0,0,32,blue));
  }).join('');
  const sticks = [sparrow,
    face(bamboo(36,26,39)+bamboo(36,70,39)),
    face(bamboo(36,26,39)+duo(70,39)),
    face(duo(26,39)+duo(70,39)),
    face(duo(25,34,jade,14)+bamboo(36,48,35,red)+duo(71,34,jade,14)),
    face(row(26,38)+row(70,38,blue)),
    face(bamboo(36,18,27,red)+row(48,27)+row(78,27)),
    face(chevrons),
    face([18,48,78].map(y=>row(y,26,jade,red)).join(''))
  ];
  const all = characters.concat(wheels,sticks,dragon);
  globalThis.tileFace = id => all[id] || '';
})();
