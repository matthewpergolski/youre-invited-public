# swan-call.m4a

The penguins' pass (`index.tsx`, `recording`): a soft, low chorus of swans calling "hoo, hoo" from the pond as the old couple walk by, 2.4 s, that swells in and fades away.

- Source: "Tundra swans.ogg" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Tundra_swans.ogg), by the U.S. Fish and Wildlife Service: tundra swans (Cygnus columbianus), location not given, from the service's sound library (http://www.fws.gov/video/sounds/39tundraswans.mp3). SHA-1 of the source file: `ffbd716550c0e3f122c8975e7b1cc96a0d162115`, the same as Commons gives.
- Licence: public domain, as a work of the United States federal government (the Commons page carries `{{PD-USGov-FWS}}`). No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 15.0 -t 2.4 -i "Tundra swans.ogg" -af "highpass=f=350,lowpass=f=3000,afade=t=in:d=0.2,afade=t=out:st=1.8:d=0.6,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 64k swan-call.m4a` (ffmpeg 9.0.2): 15.0 s to 17.4 s of the source, with the wind's rumble and the hiss cut, faded in and out; 20,880 bytes, SHA-1 `9040f2b68e0213f2a8fc5dd398ea891c67c9e1e2`. Two runs gave the same bytes.
