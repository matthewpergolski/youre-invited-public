# midnight-bell.m4a

The penguin's pass (`index.tsx`, `recording`): the twin bells of a wind-up alarm clock, ringing for midnight, and dying away.

- Source: "Mechanical Clock Ring (Directory.Audio).mp3" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Mechanical_Clock_Ring_(Directory.Audio).mp3), by Yoo-toob-FX, from Directory.Audio (https://directory.audio/sound-effects/alarms/961-mechanical-clock-ring-2, archived at https://web.archive.org/web/20230721120226/https://directory.audio/sound-effects/alarms/961-mechanical-clock-ring-2).
- Licence: CC0 1.0 (the Commons page carries `{{cc-zero}}`). No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 0.3 -t 1.9 -i "Mechanical Clock Ring (Directory.Audio).mp3" -af "afade=t=in:d=0.02,afade=t=out:st=1.5:d=0.4,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k midnight-bell.m4a`
