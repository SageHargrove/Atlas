# Working on Atlas

## Nothing personal goes in this repo

The repo is public. The person who runs Atlas is not. Before anything else:

- Never write a real fact about them, or anyone they know, into code, comments,
  tests, fixtures, docs, screenshots, commit messages, branch names or pull
  requests. That covers names, schools, employers, towns, pay, balances, loans,
  cars, health, plans, and "the bug on their screen" stories.
- What you know from memory, a chat, a connector or a file they attached counts.
  If a bug came from their data, write the test with made-up data that breaks the
  same way.
- The made-up person is Sam Rivers, in `test/fixtures/person.mjs`. Use companies
  that don't exist and `example.com` addresses. Don't make Sam a lookalike.
- Take screenshots only from `npm run demo`.
- Personal choices are settings saved with the account, never defaults in code.
- `.private-words` holds the words to block. It stays out of git. If it is missing,
  make it from what you know about them before you commit, and never print it.
- Git hooks run `scripts/private-check.mjs` on every commit, message and push.
  Never skip them with `--no-verify`. If one stops you, fix the text.

## Putting their things into Atlas

Do it through the app, never through files here. If an Atlas connector is
available, use `atlas_look` and then `atlas_add`. If not, write the lines that
`server/atlas/claudeLines.js` describes in the chat, for them to paste into
Settings, Import from Claude.

## Commits

Author them as the owner, with their GitHub noreply address. No co-author lines.
Run `npm test` first. There is no CI on push, on purpose.

## How it is put together

- `server/atlas`: pure functions, no clock and no network. `view.js` works out
  every screen. Changes are small actions in `act/`.
- `client/app`: the screens. Plain JavaScript, one page to a file. `home.js` is the
  street with the signs, `pages.js` lists the four pages with their tabs, and each page
  has its own colors and font in `style/base.css` and its own file beside it.
- `client/public/art`: the pictures. The city is one picture with every sign off, and one
  more for the light of each sign. The names on the signs are part of the picture.
- `demo`: the same screens with a made-up person and no server.
- `client/rules`: pure rules the server and the screens share. `kinds.js` is the only list of
  job types, and nobody starts with one picked.

A new account starts empty. Nothing about a line of work, a city, a partner or a bank is
assumed until somebody says so.

## Words on the screen

Read `docs/WORDING.md` before writing or changing any text the app shows, error
messages included. New lines have to pass it too.
