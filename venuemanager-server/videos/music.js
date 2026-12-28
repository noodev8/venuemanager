/*
=======================================================================
Video music
=======================================================================
The tracks a venue can choose from. The files are NOT in this repo: it is
public, and music licences such as Pixabay's don't allow passing tracks
on by themselves. They live in VIDEO_ROOT/music, and a track is only
offered when its file is there.

To add one: check its licence allows use in customers' own videos, cut a
20-second clip starting where the music is already going, put it in
VIDEO_ROOT/music as <id>.mp3, and list it here.

  ffmpeg -ss <start> -t 20 -i track.mp3 -vn -map_metadata -1 \
         -af loudnorm=I=-16:TP=-1.5 -ar 48000 -b:a 160k <id>.mp3
=======================================================================
*/

const fs = require('fs');
const path = require('path');
const config = require('../config/config');

const NO_MUSIC = 'none';

const TRACKS = [
  { id: 'summer-trip', label: 'Summer trip' },
  { id: 'heart-full', label: 'Heart full of emotion' },
  { id: 'greece', label: 'Greece' },
  { id: 'berry-deep', label: 'Berry deep' },
  { id: 'visit', label: 'Visit' },
];

/** Path of a track's file, or null if we don't have it. */
function trackFile(id) {
  if (!config.videos.root || !TRACKS.some((t) => t.id === id)) return null;
  const file = path.join(config.videos.root, 'music', `${id}.mp3`);
  return fs.existsSync(file) ? file : null;
}

const availableTracks = () => TRACKS.filter((t) => trackFile(t.id));

module.exports = { NO_MUSIC, trackFile, availableTracks };
