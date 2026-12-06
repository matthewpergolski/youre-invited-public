# bumblebee-buzz.m4a

The bee's pass (`index.tsx`, `recording`): a bumblebee's buzz as it flies by, 2.4 s, that swells in and fades away.

- Source: "Bombus buzz.ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Bombus_buzz.ogg), by Mysid, recorded in summer 2007 in Southern Finland with a home-made parabolic microphone, the author's own work. SHA-1 of the source file: `1764fe18b41964f045f5dd670b5d28f00e857f64`.
- Licence: public domain (the Commons page carries `{{PD-self}}`). No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 6.0 -t 2.4 -i "Bombus buzz.ogg" -af "highpass=f=100,afade=t=in:d=0.3,afade=t=out:st=1.9:d=0.5,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k bumblebee-buzz.m4a`
