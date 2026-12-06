# party-blower.m4a

The hedgehog's sound (`index.tsx`, `recording`): one blow on a paper party blower, with the droop as the breath runs out and the start of the paper rolling back up.

- Source: "Luftrüssel.ogg" by Flo Sorg on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Luftr%C3%BCssel.ogg), the author's own recording.
- Licence: public domain, by the author's release ("PD-self"): "I, the copyright holder of this work, release this work into the public domain. This applies worldwide." Where that is not possible: "I grant anyone the right to use this work for any purpose, without any conditions". No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 0.6 -t 1.75 -i "Luftrüssel.ogg" -af "afade=t=in:d=0.03,afade=t=out:st=1.45:d=0.3,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k party-blower.m4a`
