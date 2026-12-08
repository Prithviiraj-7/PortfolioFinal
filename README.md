# My portfolio

I'm Prithviraj, a computer science student who likes building for the web. This is where I share my projects. Right now I'm working on SkillBridge, a peer-to-peer skill marketplace.

The site uses HTML, CSS, and JavaScript, with Canvas for the artwork and Lenis for scrolling.

## Run it locally

On Windows, open a terminal in the project folder and run:

```powershell
.\dev
```

The launcher uses Python 3. On macOS or Linux, run:

```sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory public
```

Open [the local portfolio](http://127.0.0.1:4173/) and leave the terminal running while you use it. Press Ctrl+C in that terminal to stop the server.

## Deploy

Vercel serves `public/` without a build step. If the portfolio lives inside a larger GitHub repository, set the Vercel project's Root Directory to `Portfolio-website`. The deployed résumé is `public/Prithviraj_Resume.pdf`.
