/*
  Close-up reveal (12s): two close-ups of a photo, then the whole picture
  with its name, then the logo and phone number.
*/

const { EASE, WIDTH, HEIGHT, show, fitLine, fitLines, cover, coverTransform, photoTag, OPTIONS, logoTag, page } = require('../kit');

const DURATION = 12;
const CUT = 2.3; // length of each close-up
const REVEAL = CUT * 2;
const CLOSE = 8.2; // when the ending slides up
const CLOSE_UP = 2.1; // how much nearer a close-up is than the whole picture

const layout = (content, { look }) => ({
  name: fitLines(content.name, look.font, look.heavy, { width: 940, max: 150, min: 84, maxLines: 2 }),
  detail: fitLine(content.detail, look.straplineFont, look.straplineWeight, { width: 960, max: 66, min: 42 }),
  phone: fitLine(content.phone, look.font, look.heavy, { width: 960, max: 104, min: 60 }),
});

module.exports = {
  id: 'close-up',
  name: 'Close-up reveal',
  description: 'Two close-ups, then the whole dish',
  duration: DURATION,
  restAt: CLOSE - 0.05, // before the ending covers the wording
  isDraft: false,
  spots: ['First close-up', 'Second close-up'],
  hasZoom: false,
  minPhoto: 1400,
  fields: (venue) => [
    { key: 'name', label: 'Name of the dish', max: 30, value: 'Fresh from the kitchen' },
    { key: 'detail', label: 'Smaller line', max: 40, value: 'Come and try it' },
    { key: 'phone', label: 'Phone', max: 20, kind: 'phone', value: venue.phone },
  ],
  options: (brand) => [OPTIONS.colours(brand), OPTIONS.music()],
  layout,
  build({ brand, content, photo, assetUrl }) {
    const { look } = brand;
    const size = layout(content, brand);
    const at = (spot, zoom) => coverTransform(cover(photo, spot, zoom, WIDTH, HEIGHT));
    const [first, second] = photo.spots;
    const middle = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
    const css = `
.shot{position:absolute;inset:0;overflow:hidden;background:${look.accent}}
#shotB,#shotC{animation:fade .3s linear both}
#shotB{animation-delay:${CUT}s}
#shotC{animation-delay:${REVEAL}s}
#a{animation:a ${CUT + 0.4}s linear both}
#b{animation:b ${CUT + 0.4}s linear ${CUT}s both}
#c{animation:c 2.2s ${EASE.inOut} ${REVEAL}s both}
#shade{position:absolute;left:0;bottom:0;width:1080px;height:760px;background:linear-gradient(to top,rgba(0,0,0,.78),rgba(0,0,0,.5) 45%,rgba(0,0,0,0));animation:fade .8s linear ${REVEAL + 0.9}s both}
#words{position:absolute;left:0;bottom:90px;width:1080px;color:#fff;text-shadow:0 2px 24px rgba(0,0,0,.45)}
#words div{animation:rise .5333s ${EASE.out} ${REVEAL + 1.4}s both}
#name{font-weight:${look.heavy};font-size:${size.name.size}px;line-height:1.04;letter-spacing:-.01em}
#words #detail{color:#fff;font-size:${size.detail}px;line-height:80px;margin-top:10px;animation-delay:${REVEAL + 1.8}s}
#end{position:absolute;inset:0;background:${look.background};animation:up .8s ${EASE.inOut} ${CLOSE}s both}
#badge{position:absolute;left:210px;top:220px;width:660px;border-radius:50%}
#phone{position:absolute;left:0;top:1000px;width:1080px;font-weight:${look.heavy};font-variant-numeric:lining-nums;font-size:${size.phone}px;line-height:130px;animation:rise .5333s ${EASE.out} ${CLOSE + 1.5}s both}
@keyframes fade{from{opacity:0}}
@keyframes up{from{transform:translateY(1350px)}}
@keyframes a{from{transform:${at(first, CLOSE_UP)}}to{transform:${at(first, CLOSE_UP * 1.1)}}}
@keyframes b{from{transform:${at(second, CLOSE_UP * 1.1)}}to{transform:${at(second, CLOSE_UP)}}}
@keyframes c{from{transform:${at(middle, 1.7)}}to{transform:${at(middle, 1)}}}`;
    const body = `<div class="shot" id="shotA">${photoTag(photo, 'a')}</div>
<div class="shot" id="shotB">${photoTag(photo, 'b')}</div>
<div class="shot" id="shotC">${photoTag(photo, 'c')}</div>
<div id="shade"></div>
<div id="words"><div id="name">${size.name.lines.map((l) => `<span class="line" style="display:block">${show(l)}</span>`).join('')}</div><div id="detail" class="script line">${show(content.detail)}</div></div>
<div id="end">${logoTag(brand, 'badge', CLOSE + 0.4)}<div id="phone" class="line">${show(content.phone)}</div></div>`;
    return page({ id: 'close-up', duration: DURATION, brand, assetUrl, css, body });
  },
};
