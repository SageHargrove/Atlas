# How Atlas works

What each part reads, what it won't guess, and where it stops. The short version is in
the [README](../README.md).

## Career

### Where the jobs come from

Employers' own public job boards, the same pages their careers sites show. Every link goes
to the employer. LinkedIn and Indeed aren't used, because they don't allow it.

The big careers-page vendors put every customer at a predictable address. Once a month
Atlas asks [Common Crawl](https://commoncrawl.org), a public index of the web, for all of
them, then looks through a few hundred boards at a time by title only. It remembers how
many openings each one has of each kind. Boards with a kind somebody here picked join the
regular check. A quiet one gets another look every six weeks, and one that is gone twice is
forgotten.

It reads Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Workable, Recruitee and
JazzHR. Nothing is fetched until somebody picks a job type.

### The kinds of work

`client/rules/kinds.js` is the one list: nursing, teaching, software, trades and the rest.
A title decides the kind, and the narrow ones are tried first. "Account Executive,
Security" is sales.

### The rank

S to C, from two things kept apart until the end:

- **Fit:** pay against what the city costs, the place, and how close the work is to yours.
- **Odds:** how far the level is from yours, how much of your resume the posting asks for,
  and what it demands that you don't have.

### Pay and level

A stated range is read from the whole posting. When there isn't one, pay is the middle of
what similar openings state, and is marked as an estimate.

Most postings don't state a level. Those are marked as a guess and stay in the list, because
leaving them out makes the entry level look empty when it isn't.

### Two people

A second search with its own job types, and a map of the cities that have work for both.
Boards that can't be read can be pasted in as a table.

## Projects

The percentage counts three things: what is done, what a spec says is left, and ideas no
spec covers yet. A project whose specs are all finished still isn't at 100 if people keep
asking for things.

Specs are read from GitHub. Any `tasks.md` under `openspec/changes`, `specs` or
`.kiro/specs` counts, with its checkboxes as the tasks. An archived OpenSpec change counts
as finished. If the branch pushed to last is ahead of the main one and not behind it, the
plan is read from there, so work shows up before it is merged.

Private repos need a read-only token for each owner. On the server, run
`sudo bash github-token.sh` from the app folder and paste them in. They go in `.env` and are
only used for your own account.

## Finances

- **A card payment isn't spending.** It leaves checking and arrives on the card, so counting
  it would count the purchases twice. The same goes for moving money to savings. Both stay in
  the list and out of the totals.
- **Payments get sorted** by what you said last time, then by common names and words. A
  payment that is two things can be split, and so is the next one like it.
- **A balance you type in wins.** For a loan, Atlas then works forward from that day.
- **A bank's CSV file** is read on your own device. The columns are found by what they
  say. The same file twice adds nothing.
- **Places to live** are priced with rent, utilities and the drive to work, at the IRS
  mileage rate. **Cars** are scored on price, miles, age, how the brand holds up and who is
  selling. Listing sites don't allow reading them, so you type those in.

Addresses go through OpenStreetMap and OSRM. The server asks, so your browser never does.

## Calendar

Bills, interviews and deadlines are already on it. Under Lists, a timeline keeps what
happened, worked out from your own data: trips, offers, loans, certificates.

## Phone alerts

Atlas can notify your phone when a paycheck lands, when your balance falls past
a line, when a single charge is unusually large, when a **new subscription** has
quietly billed three months running at the same amount, when you pass your total
budget for the month, and when a bill is coming that matters.

Each rule is deliberately narrow, because the ones that fire constantly are the
ones that teach you to ignore the ones that matter:

- **Income** has a floor (default $150), so a friend paying you back for lunch is
  not announced as a paycheck.
- **Running low** is **tiered**, not a single line. Default $300, $200 and $100,
  each firing once on the way down, so a balance that keeps sliding keeps saying
  so instead of going quiet after the first warning. Falling past several at once
  is still one notification, naming the lowest.
- **Over budget** is your **whole month against your whole budget**, once. Never
  per category: five or six category alerts a month is normal spending wearing
  the costume of a warning.
- **Bills** alert for exactly two reasons. It is big enough to plan around (default
  over $400, so rent does and a streaming service does not), or **your checking
  cannot cover it**, at any size. An $80 charge against $60 in checking is the
  overdraft actually worth waking up for. Coverage is checked against checking
  rather than checking plus savings, because money in savings is money you still
  have to move, which is the thing being warned about.

The design constraint is the whole feature. A notification channel that cries wolf
gets muted within a week, and then you miss the real one too. So:

- **Every alert is sent once, ever.** Not once per sync, not once a day. Once.
- **Turning it on never replays your history.** The first pass runs silently and
  records what already exists as seen, so enabling alerts on an account with two
  years of transactions sends nothing at all. Changing a threshold re-baselines
  the same way, so lowering your "large charge" line cannot retro-fire on old rows.
- **Thresholds fire on the crossing, not the state.** Sitting under your low-balance
  line for a fortnight is one notification, not fourteen, and recovery has a buffer
  so hovering on the line cannot flap.
- **Several at once become one notification**, rather than six separate buzzes.
- **The payload carries only the line of text you see.** No balances, no account
  names beyond what the message says, because notifications sit on lock screens.

Alerts are checked after each bank sync, and hourly for bills coming due. They are off until
you turn them on, for each device. The bank syncs by itself about every six hours
(`AUTO_SYNC_HOURS`). On iPhone, notifications need Atlas on the Home Screen first.

## Security

- **Signing in:** passkeys, one-time recovery codes, and a switch that turns passwords off.
  Adding a passkey or making new codes needs a fresh sign-in.
- **Passwords** are hashed with scrypt, and changing one signs every other device out.
- **The bank** is read-only, through SimpleFIN. Its key is encrypted with AES-256-GCM and
  never leaves the server.
- **Requests** need the same origin, have rate limits, and take plain words only: anything
  else becomes an empty one.
- **Addresses the server fetches** are built from checked parts, so a job board or a
  notification can't point it at something on its own network.
- **Saves** carry the version they were made from, so two devices can't undo each other.
- **The page** loads nothing from anywhere else.

Everybody has their own file and can't see anyone else's. `INVITE_CODE` decides who can make
an account. Everyone shares the server's Anthropic key, if there is one.

Never commit `.env`, `users.json` or `data-*.json`. A commit hook refuses them.

## Limits

- Employers on iCIMS, Taleo or SuccessFactors publish nothing Atlas can read.
- Pay is an estimate unless the posting states it, and says so.
- Whether a job needs a clearance is less certain on Workday, where descriptions are short.
- Taxes and offers are estimates for the US.
