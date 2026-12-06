# dove-coo.m4a

The doves' pass (`index.tsx`, `recording`): one soft coo of a Barbary dove, the white dove of weddings.

- Source: "Dove cooing.ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Dove_cooing.ogg), by mary905, recorded 2008-04-30, from PDSounds (http://www.pdsounds.org/sounds/dove_cooing, record 503).
- Licence: public domain, released by its author (the Commons page carries `{{PD-author|mary905}}` and `{{PD-pdsounds.org}}`). No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 0.95 -t 1.9 -i "Dove cooing.ogg" -af "afade=t=in:d=0.03,afade=t=out:st=1.5:d=0.4,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k dove-coo.m4a`
