# music-box.m4a

The lovebirds' pass (`index.tsx`, `recording`): a few notes of a music box, as a valentine's box of sweets might play.

- Source: "Music Box Sound Effect.ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Music_Box_Sound_Effect.ogg), by Big Daddy, from SoundBible (https://soundbible.com/1619-Music-Box.html). SHA-1 of the file used: `966d56c9a500f5f228166c0d3660e85934d3323f`, the same as Commons gives.
- Licence: public domain, released by its author. The Commons page carries `{{PD-author|Big Daddy}}`, and a Commons licence review of the SoundBible page (2016-09-19). The SoundBible page says "Public Domain". No credit is required; this note keeps the source.
- Made with: `ffmpeg -i "Music Box Sound Effect.ogg" -af "afade=t=out:st=1.7:d=0.4,loudnorm=I=-18:TP=-2:LRA=11" -t 2.1 -ac 1 -ar 44100 -c:a aac -b:a 64k music-box.m4a`
