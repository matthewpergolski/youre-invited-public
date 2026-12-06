# sleigh-bells.m4a

Santa's sleigh's sound (`index.tsx`, `recording`).

- Source: "Sleigh bells.wav" on Wikimedia Commons, by The Midnite Wolf: https://commons.wikimedia.org/wiki/File:Sleigh_bells.wav
- Licence: CC0 1.0 (public domain dedication). No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 4.9 -t 1.8 -i "Sleigh bells.wav" -af "afade=t=in:d=0.03,afade=t=out:st=1.4:d=0.4,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k sleigh-bells.m4a`
