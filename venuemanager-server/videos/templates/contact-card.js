/*
  Contact card (8.9s): the logo plays, then moves down to make room for a
  photo and the venue's contact details.
*/

const { EASE, show, fitLine, cover, coverTransform, photoTag, OPTIONS, settleKeyframes, logoTag, page } = require('../kit');

const DURATION = 8.9;
const PHOTO_HEIGHT = 770;
const MOVE = 3.6; // when the logo moves down and the photo arrives
const BOX = 980; // widest a line of text may be

const layout = (content, { look }) => ({
  strapline: fitLine(content.strapline, look.straplineFont, look.straplineWeight, { width: BOX, max: 60, min: 40 }),
  phone: fitLine(content.phone, look.font, look.heavy, { width: BOX, max: 104, min: 60 }),
  address: fitLine(content.address, look.font, 600, { width: BOX, max: 44, min: 30 }),
});

module.exports = {
  id: 'contact-card',
  name: 'Contact card',
  description: 'Your logo, a photo and how to reach you',
  duration: DURATION,
  restAt: DURATION - 0.05, // where the preview waits: everything the venue typed is showing
  isDraft: false,
  spots: ['The part to keep in view'],
  hasZoom: true,
  minPhoto: 1080,
  fields: (venue, brand) => [
    { key: 'strapline', label: 'Top line', max: 40, value: brand.strapline },
    { key: 'phone', label: 'Phone', max: 20, kind: 'phone', value: venue.phone },
    { key: 'address', label: 'Address', max: 45, value: `${venue.address_line1}, ${venue.town}, ${venue.postcode}` },
  ],
  options: (brand) => [OPTIONS.colours(brand), OPTIONS.arrive(brand), OPTIONS.motion(), OPTIONS.music()],
  layout,
  build({ brand, content, photo, assetUrl }) {
    const { look } = brand;
    const size = layout(content, brand);
    const slide = content.arrive === 'slide';
    const end = cover(photo, photo.spots[0], photo.zoom, 1080, PHOTO_HEIGHT);
    const css = `
#photo{position:absolute;left:0;top:0;width:1080px;height:${PHOTO_HEIGHT}px;overflow:hidden;background:${look.accent};animation:photo .8667s ${MOVE}s both}
#settle{position:absolute;inset:0;animation:settle 5.3s linear ${MOVE}s both}
#shot{transform:${coverTransform(end)}}
#badge{position:absolute;left:110px;top:245px;width:860px;border-radius:50%;animation:badge .8667s ${MOVE}s both}
#words{position:absolute;top:1032px;width:100%}
#words div{animation:rise .5333s ${EASE.out} both}
#strapline{font-size:${size.strapline}px;line-height:66px;animation-delay:4.4s!important}
#phone{font-weight:${look.heavy};font-variant-numeric:lining-nums;font-size:${size.phone}px;line-height:120px;margin-top:6px;animation-delay:4.7333s!important}
#address{font-weight:600;font-size:${size.address}px;line-height:53px;animation-delay:5.0667s!important}
@keyframes photo{0%{${slide ? `transform:translateY(-${PHOTO_HEIGHT}px)` : 'opacity:0'};animation-timing-function:${EASE.in}}50%{${slide ? `transform:translateY(-${PHOTO_HEIGHT / 2}px)` : 'opacity:.5'};animation-timing-function:${EASE.out}}}
${settleKeyframes(content.motion)}
@keyframes badge{0%{transform:translateY(0) scale(1);box-shadow:0 0 0 0 ${look.background};animation-timing-function:${EASE.in}}50%{transform:translateY(77.5px) scale(.71);box-shadow:0 0 0 13px ${look.background};animation-timing-function:${EASE.out}}100%{transform:translateY(155px) scale(.42);box-shadow:0 0 0 26px ${look.background}}}`;
    const body = `<div id="photo"><div id="settle">${photoTag(photo, 'shot')}</div></div>
${logoTag(brand, 'badge')}
<div id="words"><div id="strapline" class="script line">${show(content.strapline)}</div><div id="phone" class="line">${show(content.phone)}</div><div id="address" class="line">${show(content.address)}</div></div>`;
    return page({ id: 'contact-card', duration: DURATION, brand, assetUrl, css, body });
  },
};
