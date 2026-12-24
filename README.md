# Agent office

A tiny pixel office that shows what your Claude Code agents are doing. Every agent has a desk. They work, raise a hand when they need you, and take breaks with Kylf the cat.

![A pixel office. A test fails and a small red bug crawls out of a desk. The office cat chases it and catches it when the tests pass. A courier brings pizza. At night a cleaning robot drives around with the cat on top, and an agent raises a hand with a question.](docs/office.gif)

It works with the VS Code extension and with `claude` in a terminal, and it can watch several projects at once. Everything stays on your computer.

## Start on Windows

1. Download the zip under [Releases](../../releases) and unzip it, outside your Unity projects. Node.js is already inside.
2. Open `Agent office.exe`, press **Add folder** and choose your project.
3. Press **Run**. The office opens in your browser.
4. Start a **new** Claude Code session in the project.

Keep the app open while you work. Next time, just open it and press **Run**.

The app is not signed, so Windows may warn you the first time: choose **More info**, then **Run anyway**. If it still does not open, see [the guide](docs/guide.md#if-windows-blocks-the-app).

**Mac, Linux, or using the code from this page:** install [Node.js](https://nodejs.org) 18 or newer, then:

```
node install.js "path/to/your/project"
node server.js "path/to/your/project"
```

Open http://localhost:4141 and start a new Claude Code session.

## What you can do

- **See who needs you.** Working, thinking, waiting for you, or finished, with a sound for each.
- **Keep it on top.** The mini window floats over Unity or any other program.
- **Look back at the day.** Who worked on what, for how long, and how the tests went.
- **Hire agents.** Write a new Claude Code subagent with a short form.
- **Earn things for the office.** Finished jobs unlock a fish tank, a hat for Kylf and more.
- **Play.** Kylf in Space runs on the arcade machine, and pauses when an agent needs you.
- **Turn it down.** Quiet mode and a switch for every extra.

![The same office at night. Desk lamps glow, and an agent with a yellow sign waits for an answer.](docs/office.png)

## If an agent never shows up

- Start a new session. Sessions that were already open may not have the hook.
- Accept the "trust this folder" question. Claude Code ignores a project's hooks until you do.
- Type `/hooks` in Claude Code to check that the hook is listed.
- If your company manages Claude Code, its settings may turn hooks off.
- If you installed Node.js yourself just now, restart VS Code so it can find it.

## Good to know

- The office shows agents. It does not run them, and you answer their questions in Claude Code.
- It sees file names, tool names and short task descriptions, not your code or your messages.
- Connecting adds one hook to `.claude/settings.local.json` in your project. **Remove** in the app takes it out again.

Everything else is in [the guide](docs/guide.md): every feature, using the office in your own page, and sending it news from your own programs.

The font is Atkinson Hyperlegible, under the SIL Open Font License (`public/fonts/OFL.txt`).
