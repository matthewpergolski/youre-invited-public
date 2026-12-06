# mallard-call.m4a

The ducks' pass (`index.tsx`, `recording`): a mother mallard's call, nine quacks that fall away, the call a duck gives to her ducklings.

- Source: "Ducks snatching.ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Ducks_snatching.ogg), by Bert76, recorded 2022-03-30 in Ravenhof park, Torhout, Belgium, the author's own work. SHA-1 of the source file: `352ed7cc239838ca34639fc7f416e71092335d2e`.
- Licence: CC0 1.0 (the Commons page carries `{{self|cc-zero}}`). No credit is required; this note keeps the source.
- Made with: `ffmpeg -t 2.46 -i "Ducks snatching.ogg" -af "highpass=f=300,afade=t=in:d=0.02,afade=t=out:st=2.38:d=0.08,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k mallard-call.m4a`
