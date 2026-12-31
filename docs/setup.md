# Set up your computer

Start here if you're new to the project. At the end you'll have the app running on your computer. It works on a Mac, Windows or Linux.

There's no server, database or password file to set up. Everything runs in your browser.

## Before you start

You need:

- **A GitHub account**, added to the project. Ask the owner to invite you, then accept the invite from your email.
- **Git**, which downloads the code and keeps track of changes. Get it at [git-scm.com](https://git-scm.com/downloads).
- **Node.js 24**, which runs the project. Get it at [nodejs.org](https://nodejs.org/en/download).
- **Visual Studio Code**, or another editor you like. Get it at [code.visualstudio.com](https://code.visualstudio.com).

To check Git and Node, open a terminal and run these. On Windows, use Git Bash, which comes with Git.

```sh
git --version
node --version    # should start with v24
```

## 1. Tell Git who you are

Your name and email go on every change you make, and everyone with access to the project can see them.

```sh
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

Use the email on your GitHub account. To keep it private, use the `noreply` address GitHub gives you under **Settings → Emails**.

**Never put a password or access token here.** It would be saved in every change you make.

## 2. Get the code

```sh
git clone https://github.com/NiDaSanti/ttg-playbook.git
cd ttg-playbook
npm ci
```

If Git asks you to sign in, use the browser option. GitHub doesn't accept your account password in the terminal.

`npm ci` installs the exact packages the project uses.

## 3. Run it

```sh
npm run dev
```

Open <http://localhost:5173>. You should see the dashboard. When you save a file, the page updates by itself. Press `Ctrl+C` in the terminal to stop.

## 4. Check that everything works

Open a second terminal in the same folder:

```sh
npm test
npm run lint
npm run build
```

All three should finish with no errors. Run them again before you share a change.

## Your first look around

1. In the app, open **Create**, draw a play and run it.
2. Open **Playbook** and watch a play against a defense.
3. In **Settings**, try each look, light and dark. **Developer** shows which file you're looking at, and clicking its name opens it in your editor.
4. Read [how the code works](codebase-guide.md). It has the folders, the main ideas and the football words.

Plays you draw are saved in your own browser. Nobody else sees them, and you won't see theirs.

## Making a change

Work on a branch, so your change can be looked at before it joins the main code.

```sh
git switch main
git pull
npm ci                          # in case the packages changed
git switch -c short-name-for-it
```

After you make the change and the three checks pass:

```sh
git status                      # look at what's going in
git add the-files-you-changed
git commit -m "What you changed"
git push -u origin short-name-for-it
```

GitHub then shows a button to open a pull request. That's where someone else reads it.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `Repository not found` | Accept the invite, and check you're signed in to the right GitHub account. |
| `command not found: npm` or `node` | Install Node.js, then open a new terminal. |
| `Unsupported engine`, or odd errors when it starts | Check that `node --version` starts with `v24`. |
| `Cannot find module` or `Cannot find package` | Run `npm ci` again. |
| The app opens at a different address | Something else is using 5173. Use the address in the terminal. |
| 3D doesn't show | Turn on hardware acceleration in your browser's settings. |
