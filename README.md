# Agent office

A small top-down pixel office that shows what your AI agents are doing. Each agent has a desk. They walk over and work, raise a hand when they need you, and take breaks in the lounge.

![A pixel office on a snowy evening. Agents type at lamp-lit desks while others take a break in the lounge.](docs/office.png)

You need [Node.js](https://nodejs.org) 18 or newer. There is nothing else to install.

## Use it with Claude Code

This works the same for the VS Code extension and for `claude` in a terminal. One office can watch several projects.

**On Windows, with the app**

1. Unzip this folder somewhere outside your Unity projects, so Unity does not import it. Keep all the files together.
2. Open `Agent office.exe`.
3. Press **Add folder** and choose your project, or drag its folder onto the window. Repeat for each project.
4. Press **Run**. The office opens in your browser.
5. Start a **new** Claude Code session in each project.

Your list is remembered, so next time just open the app and press **Run**. Keep the app open while you work. **Stop**, or closing the app, closes the office. **Remove** stops watching a project and takes the hook out of it.

The app is not signed, so Windows may warn you the first time: choose **More info**, then **Run anyway**. If Windows does not allow that, use one of these:
- `Start office.bat` does the same job in a plain window. Drag your folders into it when it asks.
- `launcher/build.bat` builds the app on your own computer from `launcher/AgentOffice.cs`, using the compiler that comes with Windows.

The list is saved in `projects.txt`. When you update the office, close it and unzip the new version over the old one, and your list stays.

**By hand, on any system**

1. Put this folder somewhere outside your Unity projects.
2. Open a terminal in this folder and connect your projects, using your own paths:

   ```
   node install.js "D:/Games/ProjectA" "D:/Games/ProjectB"
   ```

3. Start the office with the same paths, and leave it running:

   ```
   node server.js "D:/Games/ProjectA" "D:/Games/ProjectB"
   ```

4. Open http://localhost:4141, then start a **new** Claude Code session in each project.

Each project's main agent is always at its desk as `Claude: <project folder>`. A second session in the same project gets its own desk while it runs. Subagents get their own desks while they work. An `x2` after a name means two copies are running.

**The main agent never wakes up?**
- Start a new session. Sessions that were already open may not have the hook.
- Accept the "trust this folder" question. Claude Code ignores a project's hooks until you do.
- Type `/hooks` in Claude Code to check that the hook is listed.
- If your company manages Claude Code, its settings may turn hooks off.
- VS Code must be able to find `node`. If you just installed Node.js, restart VS Code.

**What the installer changes:** it adds one hook to `.claude/settings.local.json` in each project and keeps everything else in that file. If the project uses git, check that this file is ignored, because the hook contains a path on your computer. If you move this folder, press **Run** in the app once, or run the installer again. To undo:

```
node install.js --remove "D:/Games/ProjectA"
```

The hook never blocks Claude. When the office is closed, it leaves short notes in the `memory` folder, so the office knows who is busy when you open it again.

## Hire agents

Press **Hire an agent**, start from a template or write your own, and choose the project. It is saved as a Claude Code subagent in `<project>/.claude/agents/`. Ask for it by name, for example "use the C# reviewer agent on my last change". If Claude does not find it, start a new session.

Agent files you already have show up too. **Let go** renames the file to end in `.removed`. It does not delete it.

## Time

The office day starts at your real time and then runs fast: 24 minutes for a full day, so one hour passes each minute. Change it in **Settings**.

## Weather, seasons and desks

The weather outside changes by itself every few office hours. Pick one kind in **Settings** to keep it. It is made up, so it needs no internet or location.

Decorations follow today's date: Christmas from December 1 to January 6, and pumpkins from October 18 to 31.

Each agent's desk suits its job, such as speakers for audio or a drawing tablet for artists. The office guesses from the name first, then from the job description.

## Daily summary

The board on the wall counts today's finished jobs. Click it, or **Daily summary**, to see who worked on what day, for how long, how tests and builds went, and the busiest hour. Only working and thinking count as working time.

Days are kept for 30 days in the `memory` folder on your computer. Set `KEEP_DAYS` to change that.

While its helpers work, the main agent waits at its desk with an hourglass. It does not ring the bell, because it does not need you.

## Mini window

Press **Mini window** for a small office that stays on top of other programs, such as Unity. It follows whoever is working, and turns yellow when someone needs you. Click it to go back to the full office. You can drag it to a corner and resize it.

It needs Chrome or Edge, and the office tab has to stay open. It cannot appear over a program in exclusive full screen.

## Kylf and break time

Kylf is the office cat. Click Kylf to say hello. Kylf naps on the couch, looks for sunny spots, and keeps the agent that has worked longest company. To rename the cat or do without one, change the `agent-office` tag in `public/index.html`: `cat="Mimi"` or `cat="none"`.

On a break, agents get coffee, chat, take a book from the shelf, listen to music, stretch, play table tennis, water the plants or play the arcade machine. They wave a feather for Kylf and fill his bowl. Pizza arrives twice per office day, and now and then somebody starts a dance break. At Christmas they shake the presents, and at Halloween they try on the pumpkins. Late at night they doze off on the couch.

Each job has a favourite, and everyone stops as soon as there is work. Click an agent to read what they are doing. The chats are just for fun and have nothing to do with your project.

## Bugs you can see

When a test run or build fails, a small red bug crawls out of that agent's desk. Kylf chases it now and then, but it always gets away. Once the tests or build pass again, he catches it. There are never more than five at a time.

Agents also comment on their work now and then, for example when they change the same file for the fifth time. The lines are ready-made and only the file name is filled in, so this uses no tokens.

## Surprises

A courier brings the pizza. About once per office day something else happens: a pigeon flies in and Kylf wants it, or the power goes out for a moment and everybody lights candles. The power never goes out while an agent needs you, and it comes back at once if one does.

Agents have birthdays too, counted from the day they first showed up: every month in the first year, then every year. There is a cake on the desk and a small party.

## Trophies

Finished jobs earn things for the office: a fish tank at 10, a hat for Kylf at 25, a neon sign at 50, a record player at 100, a golden arcade machine at 200 and a statue at 400. Click **Trophies** to see what is next and to pick the hat. There are also trophies for special moments, like ten test runs in a row without a failure. Work from before counts too, as far as the day log goes back.

Desks fill up with cups, notes and paper while an agent works. At night a small robot cleans up, and sometimes Kylf rides along.

What you have earned is kept in `memory/progress.json`. Delete that file to start again from the day log.

## Arcade

Click the arcade machine in the lounge, or **Arcade**, to play **Kylf in Space**. Fly with the arrow keys or WASD, throw yarn with Space, and pause with P. The game pauses by itself when an agent needs you. Agents play on their breaks too. Their scores are made up, but yours are real. High scores stay in your browser.

## Visits and big moments

When Claude hands work to a subagent, the main agent walks over with a paper, and the subagent brings one back when it is done. If someone cannot leave their desk, the paper flies there.

Passing tests and builds set off confetti. Failures pulse the lights red. The hook reads the result on your computer and tells the office only "passed" or "failed". Unclear results stay quiet, for example when a command runs in the background.

If your system is set to reduce motion, agents stay at their desks and there is no confetti or flicker.

## Sound

A short rising chime plays when an agent starts a job, a longer one when it finishes, and a doorbell rings twice when it needs your answer. Each agent has its own pitch. Turn it off in **Settings**.

Browsers keep a page silent until you click it once, so click anywhere after opening or reloading the office. Keep the tab open to hear it while you work in VS Code.

## Settings and quiet mode

**Quiet mode** is one click in the top bar: no games, no chatter, no visitors. You still see who is working and still hear when an agent needs you. **Settings** has the sound, the length of a day, the weather, and a switch for each extra: Kylf, bugs, small talk, break activities, surprises and messy desks. Your choices are saved in your browser.

## Put the office in another page

```html
<script src="http://localhost:4141/office.js"></script>
<agent-office src="http://localhost:4141" day="24"></agent-office>
```

Add `sound` to the tag for chimes. `day` is how many real minutes a full day takes. `0` follows the real clock. Add `quiet` for quiet mode, and `off="bugs talk"` to leave out extras (`cat`, `bugs`, `talk`, `breaks`, `surprises`, `mess`). Pages on `localhost` are allowed. For any other address, start the server with `ORIGINS=https://my.site`.

The office is written in small files in `public/office/`. The server joins them into one `office.js`, so there is nothing to build.

You can also use it with no server. Write the one file with `node bundle.js my-page/office.js`, then:

```js
const office = document.querySelector('agent-office');
office.update({ id: 'writer', name: 'Writer', status: 'working', task: 'Drafting notes' });
office.remove('writer');
```

## Report from your own programs

Send JSON to `http://localhost:4141/api/events`:

```json
{ "agent": "Writer", "status": "working", "task": "Drafting notes" }
```

| Field | Meaning |
|---|---|
| `agent` | Name of the agent. Required. |
| `status` | `working`, `thinking`, `waiting`, `error`, `done`, `idle` or `gone` |
| `task` | What it is doing, or what it is asking |
| `tool` | Optional. Helps pick the screen and icon, for example `Edit`, `Bash`, `WebSearch` |
| `run` | Optional. An id for each copy, when several run at once |

Helpers: `clients/agent_office.py` for Python and `clients/agent-office.mjs` for JavaScript. Try `python examples/demo.py` while the office is running.

## Settings

Environment variables for `server.js`:

| Name | Default | Meaning |
|---|---|---|
| `PORT` | `4141` | If you change it, set `AGENT_OFFICE_URL` for the hook too |
| `STALE_MINUTES` | `15` | An agent that stays silent this long goes on a break. One long command gets up to 3 hours, and a question to you up to 12. |
| `ORIGINS` | none | Extra web addresses allowed to connect, separated by commas |
| `HOST` | `127.0.0.1` | Only your computer can connect. There is no password, so think before opening it to a network. |

## Good to know

- The office shows agents. It does not run them, and you answer their questions in Claude Code.
- Everything stays on your computer. The office sees file names, tool names and short task descriptions, not your code or your messages.
- Tests: `node --test`

The font is Atkinson Hyperlegible, under the SIL Open Font License (`public/fonts/OFL.txt`).
