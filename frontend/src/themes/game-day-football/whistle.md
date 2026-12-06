# whistle.m4a

The corgi's pass (`index.tsx`, `recording`): one blast of a referee's whistle, as the corgi runs the ball across the bottom of the page. The zebra beside "Thank you" is the referee.

- Source: "218318 splicesound referee-whistle-blow-gymnasium.wav" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:218318_splicesound_referee-whistle-blow-gymnasium.wav), by SpliceSound (first on Freesound, https://freesound.org/people/SpliceSound/sounds/218318/, 10 February 2014): a referee's whistle blown inside a gymnasium. SHA-1 of the source file: `e6f1406823b79f487e4945b33eb9339f5c7ccb61`, the same as Commons gives.
- Licence: CC0 1.0, a public domain dedication (the Commons page: "Creative Commons Zero, Public Domain Dedication"). No credit is required; this note keeps the source.
- Made with: `ffmpeg -i 218318_splicesound_referee-whistle-blow-gymnasium.wav -af "aformat=channel_layouts=mono,atrim=start=0.06:end=1.3,asetpts=PTS-STARTPTS,afade=t=out:st=0.95:d=0.29,volume=-9.3dB" -ac 1 -ar 44100 -c:a aac -b:a 64k whistle.m4a` (ffmpeg 9.0.2): the blast, mono, the quiet start and the hall's long echo cut, with a short fade, and 9.3 dB down to the loudness of the other looks' sounds (-18.0 LUFS, its peak at -13.7 dBFS); 1.24 s and 11,356 bytes, SHA-1 `221011266515b549c5c870f84731defc2d45ea34`. Two runs of the command gave the same bytes.
