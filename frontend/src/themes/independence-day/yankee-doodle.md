# yankee-doodle.m4a

The eagle's sound (`index.tsx`, `recording`): the concert band plays the first line of "Yankee Doodle".

- Source: "Yankee Doodle" performed by the Concert Band of the United States Air Force Heritage of America Band, track 29 of disc 1 of *Ceremonial Music* (2005), on Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Yankee_Doodle_-_Concert_Band_-_United_States_Air_Force_Heritage_of_America_Band.mp3), from the Air Force's public-domain music page (https://www.music.af.mil/Multimedia/Music/Public-Domain-Music/). SHA-1 of the file used: `fa207c3b5659374ca14084f0b800eb9d7e5bce41`, the same as Commons gives.
- Licence: public domain, as a work of the United States federal government (the Commons page carries `{{PD-USGov-Military-Air Force}}`). The Air Force lists the recording among its public-domain music. No credit is required; this note keeps the source.
- Made with: `ffmpeg -ss 16.15 -t 2.80 -i "Yankee Doodle - Concert Band - United States Air Force Heritage of America Band.mp3" -vn -map 0:a -af "afade=t=in:d=0.03,afade=t=out:st=2.50:d=0.30,loudnorm=I=-18:TP=-2:LRA=11" -ac 1 -ar 44100 -c:a aac -b:a 40k -movflags +faststart yankee-doodle.m4a`

