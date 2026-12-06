# rattle-shake.m4a

The stork's pass (`index.tsx`, `recording`): "shh-shk", a baby's rattle shaken twice, soft and short, as the duckling in the bundle might shake one.

- Source: "Babys rattle.ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Babys_rattle.ogg), by ezwa, 2007, from PDSounds (record 117): the noise of a baby's rattle, beads in a toy. SHA-1 of the source file: `f74ce997ff2799535a64cf3ccbdf30bdd9d7ef4b`, the same as Commons gives.
- Licence: public domain, released by its author. The Commons page carries `{{PD-author|ezwa}}` and `{{PD-pdsounds.org}}`. No credit is required; this note keeps the source.
- Made with: `ffmpeg -i "Babys rattle.ogg" -map 0:a -af "atrim=start=2.22:end=3.2,asetpts=PTS-STARTPTS,highpass=f=180,afade=t=in:d=0.01,afade=t=out:st=0.84:d=0.14,loudnorm=I=-20:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k rattle-shake.m4a` (ffmpeg 9.0.2): the source from 2.22 s to 3.2 s, one short shake and one longer, with the low hum cut, faded at both ends, and a little softer than the other looks' calls. 0.98 s and 9,288 bytes; SHA-1 `80edb7d0ced3ace8f4b1b69428cb24ad4cdb71f2`. Two runs made it byte for byte the same.
