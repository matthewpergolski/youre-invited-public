# desk-bell.m4a

The beaver's pass (`index.tsx`, `recording`): one ring of a desk bell, the bell on a front desk that says "here I am".

- Source: "service bell ring" on Freesound (https://freesound.org/people/AlaskaRobotics/sounds/221515/), by AlaskaRobotics: one tap of a service bell, and its ring. The file used is Freesound's HQ preview of it (https://cdn.freesound.org/previews/221/221515_1282865-hq.mp3), SHA-1 `7e0b3c28f2cf8684bc337a848444d14db2c314ae`.
- Licence: Creative Commons 0 (CC0 1.0), a public domain dedication (the sound's Freesound page: "Creative Commons 0"). No credit is required; this note keeps the source.
- Made with: `ffmpeg -i 221515_1282865-hq.mp3 -af "aformat=channel_layouts=mono,atrim=start=0.22:end=1.6,asetpts=PTS-STARTPTS,afade=t=out:st=1.0:d=0.38,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k desk-bell.m4a` (ffmpeg 9.0.2): the tap and its ring, made mono, cut at 1.38 s with a fade, and brought to the other looks' loudness (-18.0 LUFS, its peak at -4.8 dBFS); 1.38 s and 12,534 bytes, SHA-1 `417041accf151602d9c0b71c2341280a6169d97b`. Two runs of the command gave the same bytes.
