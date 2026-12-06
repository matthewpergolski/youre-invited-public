# belly-laugh.m4a

The bears' pass (`index.tsx`, `recording`): a hearty "ha-ha-ha" from one man that falls away, as a dad laughs with his cub on his shoulders.

- Source: "Laughter.ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Laughter.ogg), by ezwa, recorded 2007-04-18, from PDSounds (http://www.pdsounds.org/sounds/laughter, record 137). SHA-1 of the file used: `e46f1ee739d737af4efa4ddf639eb94bc00e7f08`, the same as Commons gives.
- Licence: public domain, released by its author (the Commons page carries `{{PD-author|ezwa}}` and `{{PD-pdsounds.org}}`). No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 2.85 -t 1.95 -i Laughter.ogg -af "afade=t=in:d=0.03,afade=t=out:st=1.5:d=0.45,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k belly-laugh.m4a` (ffmpeg 9.0.2): the second laugh of the recording, an in-breath and six "ha"s, 1.95 s and 17,116 bytes.
