# cackle.m4a

The witch's sound (`index.tsx`, `recording`): about forty people laughing like villains plotting world domination.

- Source: "Evil laugh.ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Evil_laugh.ogg), from "020_evil_laugh.wav" by freesound on Freesound (https://freesound.org/people/freesound/sounds/50176/).
- Licence: CC0 1.0 (public domain dedication), stated on both pages. No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 6.3 -t 1.9 -i "Evil laugh.ogg" -af "afade=t=in:d=0.04,afade=t=out:st=1.5:d=0.4,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k cackle.m4a`
