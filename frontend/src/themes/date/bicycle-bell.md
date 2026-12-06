# bicycle-bell.m4a

The foxes' pass (`index.tsx`, `recording`): one ring of a bicycle bell, the bell the front fox rings.

- Source: "Bicycle ring bell" on Freesound (https://freesound.org/people/lechufly/sounds/405572/), by lechufly: a thumb bell on a bicycle, rung eight times. The file used is Freesound's HQ preview of it (https://cdn.freesound.org/previews/405/405572_5197114-hq.mp3), SHA-1 `88efe7f067724968fa1af2ba53a3283bfe528f2a`.
- Licence: Creative Commons 0 (CC0 1.0), a public domain dedication (the sound's Freesound page: "Creative Commons 0", https://creativecommons.org/publicdomain/zero/1.0/). No credit is required; this note keeps the source.
- Made with: `ffmpeg -i 405572_5197114-hq.mp3 -af "aformat=channel_layouts=mono,atrim=start=9.1:end=10.5,asetpts=PTS-STARTPTS,afade=t=out:st=1.0:d=0.4,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k bicycle-bell.m4a` (ffmpeg 9.0.2): the fourth ring and its fade, made mono, cut at 1.4 s with a fade, and brought to the other looks' loudness (-18.0 LUFS, its peak at -8.4 dBFS); 1.4 s and 12,634 bytes, SHA-1 `dd053c720d322898cab7435c1e3d3579836aedb8`. Two runs of the command gave the same bytes.
