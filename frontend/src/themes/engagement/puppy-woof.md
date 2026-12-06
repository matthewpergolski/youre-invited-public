# puppy-woof.m4a

The puppy's pass (`index.tsx`, `recording`): "woof, woof", two short happy barks, as a puppy calls out that it has the ring.

- Source: "George vuf 1996.ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:George_vuf_1996.ogg), by Broadbeer, about 1996: one bark of George, a labrador. SHA-1 of the source file: `87ae5549210a973ffa7c735b6251efd75f39d2ae`, the same as Commons gives.
- Licence: public domain, released by its author (the Commons page carries `{{PD-self}}`). No credit is required; this note keeps the source.
- Made with: `ffmpeg -i "George vuf 1996.ogg" -filter_complex "[0:a]aformat=channel_layouts=mono,asetrate=49392,aresample=44100,afade=t=in:d=0.01,afade=t=out:st=0.24:d=0.05,asplit[a][b];[b]adelay=420[b2];[a][b2]amix=inputs=2:normalize=0,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k puppy-woof.m4a` (ffmpeg 9.0.2): the one bark, raised 12% in pitch for a younger dog and played twice, 0.42 s apart; 0.71 s and 6,783 bytes.
