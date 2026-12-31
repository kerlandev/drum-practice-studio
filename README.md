# Pocket — Drum Practice Studio

Pocket is an interactive drum-practice app designed to help drummers learn and rehearse passages. It pairs a song timeline with a visual drum kit and color-coded cues for left and right hands and feet.

[Open the demo](https://kerlandev.github.io/drum-practice-studio/)

---

## What it is

- A timeline organized by instrument, section and bar.
- A visual drum kit with color-coded limb cues.
- Playback, tempo adjustment, bar loops, a click and count-in help break passages down for practice.
- Hits can be added and reviewed, including buzz-roll notation and hi-hat pedal states.
- Landscape and portrait views.

## Built with

- React and TypeScript
- esbuild for the frontend bundle
  
---

## About this repository

The static demo uses one synthetic exercise; personal recordings and the local library backend are not included. Library and song search are unavailable in this version.



## Running locally

Clone the repository and serve the prebuilt demo with Python 3:

```sh
git clone https://github.com/kerlandev/drum-practice-studio.git
cd drum-practice-studio
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open http://127.0.0.1:8000/ in a browser. To rebuild the frontend, install Node.js and npm, then run `npm ci` and `npm run build` in `demo` and serve `demo/dist` instead.

---

## Screenshots

**Portrait kit view**

<img src="pocket-portrait.png" alt="Portrait drum kit with color-coded limb cues" width="350">

**Timeline and practice interface**

![Practice interface with timeline, drum kit, and playback controls](pocket-workflow.jpg)
