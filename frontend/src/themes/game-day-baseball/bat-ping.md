# bat-ping.m4a

The raccoon's pass (`index.tsx`, `recording`): the ping of a bat as it hits the ball, and the raccoon runs.

- Source: "Fake Metal Bat.wav" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Fake_Metal_Bat.wav), by Shawn Eary (own work): his sound of a metal bat hitting a baseball. SHA-1 of the source file: `4e8d6b3f250b4a5d01040ef088a3841a1e58a187`, the same as Commons gives.
- Licence: CC0 1.0, a public domain dedication (the Commons page: "Creative Commons Zero, Public Domain Dedication"). No credit is required; this note keeps the source.
- Made with: `ffmpeg -i "Fake Metal Bat.wav" -af "aformat=channel_layouts=mono,atrim=start=0:end=0.46,asetpts=PTS-STARTPTS,afade=t=out:st=0.34:d=0.12,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k bat-ping.m4a` (ffmpeg 9.0.2): the hit and its ring, made mono, cut at 0.46 s with a short fade, and brought to the other looks' loudness as far as its peak lets it (-22.0 LUFS, its peak at -2.5 dBFS: the source's own peak is over full scale); 0.46 s and 4,906 bytes, SHA-1 `227ec58bb2fdc52a4ad2b24464b74a4440945840`. Two runs of the command gave the same bytes.
