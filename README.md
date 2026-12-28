![Thirty small pets in three rows under the name Pawnter](docs/images/hero.png)

# Pawnter

Pawnter puts a small pet on your Windows desktop that chases your mouse pointer. Pick one of 30 pets, or swap the pointer for one of 6 objects, then change its colours, dress it up, choose how it walks and give it a name. The settings come in 10 languages.

**[Download for Windows](../../releases/latest)** · [Changelog](CHANGELOG.md) · [Report a problem](../../issues/new/choose)

![A brown dog running after the pointer and leaving paw prints](docs/images/chase.gif)

## What it does

- Your pet walks when you move slowly and runs when you move fast.
- Click, and it reaches out a paw, wing or tentacle and pats the pointer. Keep clicking and it gets happy.
- Leave the mouse alone and it turns to face you, sits down, then naps. The pointer fades too, by as much as you choose.
- When you move again, it opens its eyes and stands up before it sets off.
- It works over other apps and over the Start menu.
- It steps aside in full-screen games, and in any app you add to a list. It stays for full-screen video.

![A cat, a duck and an octopus each patting the pointer](docs/images/pat.gif)

![A black cat sitting down to nap, then waking up to follow the pointer](docs/images/rest.gif)

### It joins in

Your pet notices what you're doing:

- Swing the pointer about, then stop, and it gets dizzy.
- Type, and it types along on a tiny keyboard. Type fast and it breaks into a sweat.
- Scroll, and it puts on its glasses and reads.
- Drag something, and it carries a parcel on its head until you let go.
- When the computer is busy, it waits with an hourglass.
- There are a few small surprises too. Try running into the edge of the screen.

You can switch each one off under **Extras**.

![A dizzy frog, a cat typing, a fox reading, a dog carrying a parcel and a bear waiting by an hourglass](docs/images/reactions.gif)

### Make it yours

Change the main colour, second colour, markings, eyes, size, pointer dot and trail. Give your pet a name and something to wear. You can save looks, or copy one as a short code and send it to someone.

| Pick a cursor | Change the style |
| --- | --- |
| ![Settings window with a search box, groups and a grid of pets](docs/images/settings-cursor.png) | ![Settings window with things to wear and colours for a panda](docs/images/settings-style.png) |

![Seven things to wear: bow, scarf, party hat, crown, flower, beanie and glasses](docs/images/wear.png)

Every pet has its own build and its own way of getting around: frogs squat and hop, axolotls crawl, deer prance. Under **Style** you can pick another way of walking for any of them.

![A raccoon walking, creeping, hopping, on two legs and floating](docs/images/walks.gif)

The six objects replace the pointer itself:

![Arrow, hand, pencil, wand, rocket and paper plane](docs/images/objects.png)

### The pointer still tells you things

It changes shape over text, links and window edges, and while something loads.

![Nine pointer shapes: text, link, resize, corner, move, precise, blocked, loading and help](docs/images/shapes.png)

### In your language

Pawnter follows the language Windows uses, or you can pick one under **Extras**: English, 中文, हिन्दी, Español, العربية, Français, বাংলা, Português, Bahasa Indonesia or اردو. Native speakers haven't checked the translations yet, so [corrections are welcome](../../issues/new/choose). What the pets say stays in English.

![The settings window in Hindi, Arabic and Chinese](docs/images/languages.png)

## Install

1. Download `Pawnter-Setup-<version>.exe` from [Releases](../../releases/latest).
2. Open it. The installer isn't code-signed, so Windows may show a warning. Choose **More info**, then **Run anyway**.
3. Pick a folder and finish. Pawnter adds icons to your desktop and Start menu.

To update, quit Pawnter from its tray icon and run the newer installer. Your settings stay.

To remove it, use **Settings > Apps** in Windows.

## Use

- Open **Settings** from the tray icon to change your cursor. **Quit** is there too.
- Press <kbd>Ctrl</kbd>+<kbd>Alt</kbd>+<kbd>P</kbd> anywhere to pause or resume.
- In the settings window, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undoes a change and <kbd>Ctrl</kbd>+<kbd>Y</kbd> brings it back.
- Under **Extras** you can also ask your pet to remind you to stretch every 30 or 60 minutes.
- Under **Extras** you can keep your normal pointer, choose where Pawnter pauses, or start it when you sign in.

![The Extras tab, with switches for how Pawnter behaves on this computer](docs/images/settings-extras.png)

## If something looks wrong

**My normal pointer is still hidden after Pawnter closed.** Pawnter puts it back when it quits, even after a crash. If that ever fails, sign out and back in, or open **Mouse settings > Additional mouse settings > Pointers** and press **OK**.

**The pet flickers over the Start menu.** Turn off **Show on top of Windows menus** in Extras, and please [report it](../../issues/new/choose).

**It hides during a video.** Pawnter knows common browsers and video players by name. Report the player you use so it can be added.

## Privacy

Pawnter has no account, ads or tracking, and doesn't send anything over the internet. Your settings are kept in one file on your computer. To pause in the right places, it checks which app is in front, and it saves only the names you add to the list.

To type along with you, it notices that keys are being pressed. It never saves, logs or sends which ones, and you can switch this off: turn off both **Type along with me** and **Read while I scroll** under **Extras**, and it stops checking the keyboard. The code is in [`src/native.js`](src/native.js), in `input()`.

## Build it yourself

You need [Node.js](https://nodejs.org) (LTS).

```bash
npm ci
npm start
```

| Command | What you get in `dist` |
| --- | --- |
| `npm run dist:win` | Windows installer |
| `npm run dist:portable` | Single Windows file, no install |
| `npm run dist:linux` | Linux AppImage |
| `npm run dist:mac` | macOS disk image (build it on a Mac) |

Releases are for Windows. The code also has Linux (X11) and macOS support, but the macOS version hasn't been tested, and some features only work on Windows.

<details>
<summary>The Electron download times out</summary>

On a slow connection the build can stop after 10 minutes. Download Electron on its own. If it stops, run the same command again and it continues.

```bash
curl -L -C - --create-dirs -o download/electron-v45.8.2-win32-x64.zip https://github.com/electron/electron/releases/download/v45.8.2/electron-v45.8.2-win32-x64.zip
```

Then build with that file:

```bash
npm run dist:win -- -c.electronDist=download
```

</details>

### Where things are

| Path | What it holds |
| --- | --- |
| `web/index.html` | The pets, the pointer and the settings page. Edit this one. |
| `ui/` | A copy made from `web/` that works offline. Run `npm run sync-ui` after each edit. |
| `src/main.js` | Windows, tray, settings and full-screen rules |
| `src/native.js` | Calls to the operating system for the pointer |
| `src/watchdog.js` | Brings the normal pointer back if the app stops |
| `docs/RELEASING.md` | How to publish a new version |

## Inspiration

Pawnter was inspired by [Cat cursor](https://www.catcursor.space), made by [Bitan (@bitan_builds)](https://x.com/bitan_builds). If you like the idea, have a look at the original.

Pawnter is a separate project. It isn't made or endorsed by Bitan.

## Licence

Pawnter's code is under the [MIT licence](LICENSE). The fonts and libraries keep their own licences, listed below.

## Credits

Built with [Electron](https://www.electronjs.org) and [Koffi](https://koffi.dev). Fonts are [Figtree](https://github.com/erikdkennedy/figtree) and Caveat Brush. Icons are from [Keyline Icons](https://keylineicons.com). Their licences are in [`licenses/`](licenses).
