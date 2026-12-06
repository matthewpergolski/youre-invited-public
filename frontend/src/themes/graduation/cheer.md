# cheer.m4a

The owl's pass (`index.tsx`, `recording`): a short "hooray!" from a few people, as when the caps go up.

- Source: "Hurray.ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Hurray.ogg), by starlite, recorded 2007-04-02, from PDSounds (http://www.pdsounds.org/sounds/hurray, record 44). SHA-1 of the file used: `1c9b67f9090c4b102864026672d9c7b57d8baf53`, the same as Commons gives.
- Licence: public domain, released by its author (the Commons page carries `{{PD-author|starlite}}` and `{{PD-pdsounds.org}}`). No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 0.25 -t 2.4 -i Hurray.ogg -af "afade=t=in:d=0.04,afade=t=out:st=1.9:d=0.5,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k cheer.m4a`
