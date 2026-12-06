# chair-bell.m4a

The deckchair's pass (`index.tsx`, `recording`): "ring, ring", the bell on the chair's armrest, as the tortoise rolls by.

- Source: "Bicycle-bell-1.wav" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Bicycle-bell-1.wav), by Soundscape_Leuphana (recorded and edited by Marcus Speckin, 12 November 2013): a bicycle bell rung twice, on the Leuphana university campus in Lüneburg. SHA-1 of the source file: `59504d2bd697908fa6d6c21591b507dcf3ecb3dc`, the same as Commons gives.
- Licence: CC0 1.0, a public domain dedication (the Commons page: "This file is made available under the Creative Commons CC0 1.0 Universal Public Domain Dedication", in its category CC-Zero). No credit is required; this note keeps the source.
- Made with: `ffmpeg -i Bicycle-bell-1.wav -af "aformat=channel_layouts=mono,atrim=end=1.3,afade=t=out:st=1.05:d=0.25,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k chair-bell.m4a` (ffmpeg 9.0.2): the two rings, made mono, cut after 1.3 s with a short fade, at the loudness of the other looks' sounds; 1.3 s and 11,811 bytes, SHA-1 `128af5e89724fe3728c49f066540ebb810c343bc`. Two runs of the command gave the same bytes.
