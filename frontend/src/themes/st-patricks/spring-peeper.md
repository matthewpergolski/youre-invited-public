# spring-peeper.m4a

The balloon's pass (`index.tsx`, `recording`): two peeps of a spring peeper, the little tree frog that sings in March, around St. Patrick's Day.

- Source: "Spring Peeper (Pseudacris crucifer).ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Spring_Peeper_(Pseudacris_crucifer).ogg), by Don Becker (User:Psyon), recorded 2016-04-30, his own work.
- Licence: CC0 1.0 (the Commons page carries `{{self|cc-0}}`). No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 3.3 -t 2.4 -i "Spring Peeper (Pseudacris crucifer).ogg" -af "highpass=f=1500,afade=t=in:d=0.03,afade=t=out:st=2.25:d=0.15,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k spring-peeper.m4a`
