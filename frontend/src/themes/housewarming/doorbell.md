# doorbell.m4a

The snail's pass (`index.tsx`, `recording`): "ding-dong", the doorbell of the little house on its back, as the snail crosses the bottom of the page.

- Source: "Sound Effect - Door Bell.ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Sound_Effect_-_Door_Bell.ogg), by Amada44 (own work, 17 April 2014): an electric doorbell's two-tone chime, a high "ding" and a lower "dong". SHA-1 of the source file: `aed3d54e71e1309b820c78b6e7d6aa3d8614eac3`, the same as Commons gives.
- Licence: CC0 1.0, a public domain dedication (the Commons page: "This file is made available under the Creative Commons CC0 1.0 Universal Public Domain Dedication", in its category CC-Zero). No credit is required; this note keeps the source.
- Made with: `ffmpeg -i Sound_Effect_-_Door_Bell.ogg -af "aformat=channel_layouts=mono,atrim=start=0.25:end=2.0,asetpts=PTS-STARTPTS,afade=t=out:st=1.45:d=0.3,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k doorbell.m4a` (ffmpeg 9.0.2): the "ding" and the "dong", made mono, the quiet start cut, cut after 1.75 s with a short fade, at the loudness of the other looks' sounds; 1.75 s and 15,616 bytes, SHA-1 `8388635240d8a64ca349af47490ee5c8265a0579`. Two runs of the command gave the same bytes.
