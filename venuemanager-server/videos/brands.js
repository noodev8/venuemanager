/*
=======================================================================
Video brands
=======================================================================
Each venue's look for its videos, by venue id. The venue can only pick
one of its own colour sets (the first is the default); the rest is fixed. A venue needs an entry here (and an animated round
logo in ./logos) before 'videos' is switched on for it.
=======================================================================
*/

const fs = require('fs');
const path = require('path');

const logo = (name) => fs.readFileSync(path.join(__dirname, 'logos', `${name}.svg`), 'utf8');

const BRANDS = {
  // The Nags Head Inn
  1: {
    slug: 'nags-head',
    logo: logo('nagshead'),
    arrive: 'fade',
    strapline: 'AA Rosette dining & 5-star rooms',
    colours: [
      { id: 'burgundy', label: 'Burgundy', background: '#7A1E22', ink: '#F6EEDF', accent: '#F0CF8E' },
      { id: 'cream', label: 'Cream', background: '#F6EEDF', ink: '#7A1E22', accent: '#7A1E22' },
      { id: 'charcoal', label: 'Charcoal', background: '#222222', ink: '#F6EEDF', accent: '#F0CF8E' },
    ],
    look: {
      straplineFont: 'Cormorant Garamond',
      straplineWeight: 500,
      font: 'Crimson Pro',
      heavy: 600,
    },
  },
  // The Inglenook
  2: {
    slug: 'inglenook',
    logo: logo('inglenook'),
    arrive: 'slide',
    strapline: 'Breakfasts, lunches & homemade cakes',
    colours: [
      { id: 'cream', label: 'Cream', background: '#F7F1E5', ink: '#1E4A35', accent: '#1E4A35' },
      { id: 'green', label: 'Green', background: '#1E4A35', ink: '#F7F1E5', accent: '#F7F1E5' },
    ],
    look: {
      straplineFont: 'Instrument Serif',
      straplineWeight: 400,
      font: 'Bricolage Grotesque',
      heavy: 800,
    },
  },
};

const getBrand = (venueId) => BRANDS[venueId] || null;

module.exports = { getBrand };
