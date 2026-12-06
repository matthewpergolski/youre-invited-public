# gull.m4a

The gull's sound (`index.tsx`, `recording`): a European herring gull in flight, three calls, over the bay of Mont-Saint-Michel. She is behind the plane, and she wants the pilot's sandwich.

- Source: "XC707075 - European Herring Gull - Larus argentatus.mp3" on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:XC707075_-_European_Herring_Gull_-_Larus_argentatus.mp3), from xeno-canto (https://xeno-canto.org/707075), by Sonothèque ADVL, 2021.
- Licence: CC0 1.0 (public domain dedication), stated on the Commons page. No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 5.33 -t 2.42 -i gull.mp3 -af "highpass=f=350,afade=t=in:d=0.04,afade=t=out:st=2.15:d=0.27,loudnorm=I=-18:TP=-2:LRA=11" -map_metadata -1 -ac 1 -ar 44100 -c:a aac -b:a 48k gull.m4a`
