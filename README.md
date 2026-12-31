# Atlas

**One home for your finances, career, projects and calendar.** Self-hosted, so all of
it stays on a server you own.

![The front page: a city street at night, with a neon sign for each of the four pages](docs/screenshots/home.jpg)

The signs are the menu. Each one flickers on and opens its page, and every page has its
own look: a trading screen, a scroll under a red moon, a code editor and a wall calendar.
The small figure in the corner is Atlas. Tap him to go home.

## Try it

```bash
git clone https://github.com/SageHargrove/Atlas.git
cd Atlas
npm install
npm run demo
```

That opens the whole app with a made-up person's data. No account, no server, and
nothing is saved. Add `?new` to the address to see a new account.

## What it does

![Finances: what is in the bank over time, what is left to spend, and every account](docs/screenshots/finances.jpg)

- **Finances.** Reads your bank through SimpleFIN (read-only) or a CSV file, sorts
  payments, and draws your balance through to payday. Type `Jacket $240` and it says whether the
  month can take it. Loans, investing, savings goals, your car and places to live are
  in there too.
- **Career.** For any kind of work. Finds employers' job boards by itself and reads the ones with work for
  you, straight from the source. Every opening gets a rank from S to C, from how well
  it fits you and your odds. Applications update from your email. It can run a second
  search for a partner and map the cities that work for both.
- **Projects.** How far along each one really is, read from GitHub. A square for
  everything there is to do: done, written in a spec, or an idea no spec covers yet.
- **Calendar.** Month by month, with bills, interviews and deadlines already on it.
  Hand it a class syllabus (PDF or Word) and it pulls out the exams, due dates and
  meeting times. Trips, birthdays with gifts and budgets, habits and chores are here
  too. Imports `.ics` files, and syncs to your phone.

One box finds or adds anything (`dentist friday 9:30`), and everything can be undone
and redone.

![On a phone: the front page, job openings, a project and the month](docs/screenshots/phone.jpg)

## Make it yours

A new account starts empty and asks what you want. You can change it later in Settings.

- Turn off the pages you don't use. Their signs go dark.
- Pick the job types and cities to search, and words that rule a job out.
- Turn on a second search for someone else, with their own job types.

Settings can also make a private link for Claude. Tell it something in any chat and it
puts it in your Atlas. It can look, add and undo, but never delete.

None of that is in the code. It is saved with your account, so updating Atlas
never overwrites it.

## Run your own

```bash
cp .env.example .env
npm run build
npm start
```

For a quick look on your own machine, remove `NODE_ENV` and `FORCE_SECURE_COOKIE`
from `.env` first; they are for a real server behind HTTPS. Then open
`http://localhost:3001`. `INVITE_CODE` decides who can make an
account, and each person has their own data.

[`DEPLOY-ORACLE.md`](DEPLOY-ORACLE.md) walks through a free Oracle Cloud server with
HTTPS and encrypted backups. `sudo bash auto-update.sh install` makes that server
follow this repo by itself.

## How it's built

- **Server:** Express, no database. Each person is one JSON file with
  revision-checked, locked writes, so two devices can't overwrite each other.
- **Logic:** pure functions in `server/atlas`. One call works out everything the
  screens show, so no two of them can disagree about a total. A tap posts one small
  action, and undo keeps only the difference that action made.
- **Screens:** plain JavaScript in `client/app`, with no framework. The city was
  modelled in 3D and rendered once per sign, so each one's light is its own layer and
  can flicker by itself. It respects reduced motion.
- **Specs:** reads the checkboxes in OpenSpec, Spec Kit and Kiro `tasks.md` files, in
  one call per repo, and only opens a file again when it has changed.
- **Security:** passkeys with an optional passkey-only mode, bank tokens encrypted
  with AES-256-GCM, a strict content security policy, rate limits and a sign-in log.
- **Job boards:** nothing to type in. Once a month it asks Common Crawl's public index
  for every company on the big careers-page vendors, looks through them a few hundred
  at a time, and polls the ones that are hiring for your kind of work.
- **Private by design:** a commit hook blocks names, emails, addresses and keys, plus
  your own list of words, so personal details can't end up in the repo.
- **Tests:** `npm test` runs the real functions, no browser or network needed.

[`docs/DETAILS.md`](docs/DETAILS.md) has the reasoning behind the job scores, the
money rules and the alerts, along with the known limits.

## Credits

The little figure's head began as the Plato scan from
the [Three D Scans](https://threedscans.com) project by Oliver Laric, in
[Keijiro Takahashi's lighter version](https://github.com/keijiro/ThreeDScans).
His body began as the [MakeHuman](http://www.makehumancommunity.org) base mesh
(CC0). The coastlines are [Natural Earth](https://www.naturalearthdata.com)
(public domain). The type is Outfit, Audiowide, Chakra
Petch, Shippori Mincho and JetBrains Mono (SIL Open Font License, see
`client/app/type/LICENSE.txt`). The city, the red moon and everything else was
modelled and painted for Atlas.

MIT licensed. See [`LICENSE`](LICENSE).
