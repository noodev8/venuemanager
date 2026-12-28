/*
  Big text (8.5s): a headline lands word by word on the brand colour, then
  drops down to reveal the photo, with a smaller line and the logo.
*/

const { EASE, show, fitLine, fitLines, cover, coverTransform, photoTag, OPTIONS, settleKeyframes, logoTag, page } = require('../kit');

const DURATION = 8.5;
const PHOTO_HEIGHT = 780;
const MOVE = 3;
const LINE = 1.02; // headline line height
const SHRINK = 0.62; // headline size once it has moved down

const layout = (content, { look }) => ({
  headline: fitLines(content.headline, look.font, look.heavy, { width: 940, max: 210, min: 96, maxLines: 3 }),
  detail: fitLine(content.detail, look.straplineFont, look.straplineWeight, { width: 960, max: 62, min: 42 }),
});

module.exports = {
  id: 'big-text',
  name: 'Big text',
  description: 'A bold headline for an offer, event or notice',
  duration: DURATION,
  restAt: DURATION - 0.05,
  isDraft: false,
  spots: ['The part to keep in view'],
  hasZoom: true,
  minPhoto: 1080,
  fields: () => [
    { key: 'headline', label: 'Headline', max: 36, value: 'Come and see us' },
    { key: 'detail', label: 'Smaller line', max: 40, value: 'We would love to welcome you' },
  ],
  options: (brand) => [OPTIONS.colours(brand), OPTIONS.motion(), OPTIONS.music()],
  layout,
  build({ brand, content, photo, assetUrl }) {
    const { look } = brand;
    const { headline, detail } = layout(content, brand);
    const block = headline.lines.length * headline.size * LINE;
    // Headline starts in the middle of the frame, ends centred above the smaller line
    const drop = PHOTO_HEIGHT + 45 + 355 / 2 - 675;
    let word = 0;
    const lines = headline.lines
      .map((line) => `<div class="line">${line.split(' ').map((w) => `<span style="animation-delay:${(0.3 + word++ * 0.16).toFixed(2)}s">${show(w)}</span>`).join(' ')}</div>`)
      .join('');
    const css = `
#photo{position:absolute;left:0;top:0;width:1080px;height:${PHOTO_HEIGHT}px;overflow:hidden;background:${look.accent}}
#settle{position:absolute;inset:0;animation:settle ${DURATION - MOVE}s linear ${MOVE}s both}
#shot{transform:${coverTransform(cover(photo, photo.spots[0], photo.zoom, 1080, PHOTO_HEIGHT))}}
#panel{position:absolute;left:0;top:0;width:1080px;height:1350px;background:${look.background};animation:panel .9s ${EASE.inOut} ${MOVE}s both}
#headline{position:absolute;left:0;top:${(675 - block / 2).toFixed(1)}px;width:1080px;font-weight:${look.heavy};font-size:${headline.size}px;line-height:${LINE};letter-spacing:-.01em;animation:headline .9s ${EASE.inOut} ${MOVE}s both}
#headline span{display:inline-block;animation:land .5s cubic-bezier(.2,1.3,.4,1) both}
#detail{position:absolute;left:0;top:1222px;width:1080px;font-size:${detail}px;line-height:70px;animation:rise .5333s ${EASE.out} 4.1s both}
#badge{position:absolute;left:48px;top:48px;width:230px;border-radius:50%;box-shadow:0 0 0 10px ${look.background};animation:pop .5s cubic-bezier(.3,1.4,.5,1) 3.9s both}
${settleKeyframes(content.motion)}
@keyframes panel{from{transform:translateY(0)}to{transform:translateY(${PHOTO_HEIGHT}px)}}
@keyframes headline{from{transform:none}to{transform:translateY(${drop}px) scale(${SHRINK})}}
@keyframes land{from{opacity:0;transform:translateY(70px) scale(.8)}}
@keyframes pop{from{opacity:0;transform:scale(0)}}`;
    const body = `<div id="photo"><div id="settle">${photoTag(photo, 'shot')}</div></div>
<div id="panel"></div>
<div id="headline">${lines}</div>
<div id="detail" class="script line">${show(content.detail)}</div>
${logoTag(brand, 'badge', 3.9)}`;
    return page({ id: 'big-text', duration: DURATION, brand, assetUrl, css, body });
  },
};
