/* Somebody who does not exist, with six months of ordinary life in the shape
   Atlas saves it. The tests run on this, and so does the demo, so nobody's real
   numbers are ever needed to look at a screen. */
import { addDays, dayIn, month, nextMonth, weekday } from "../../server/atlas/days.js";
import { kindOf } from "../../client/rules/kinds.js";

/* same numbers every time */
const dice = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

export function person(today) {
  const r = dice(7), pick = (l) => l[Math.floor(r() * l.length)], txns = [], start = nextMonth(month(today), -6) + "-01"; let k = 0;
  const cats = [["rent", "Rent", 1050], ["groc", "Groceries", 450], ["eat", "Eating out", 220], ["gas", "Transport", 150], ["util", "Utilities", 200], ["subs", "Subscriptions", 60], ["fun", "Fun", 200], ["shop", "Clothes", 80]].map(([id, name, limit]) => ({ id, name, limit }));
  const put = (date, kind, amount, note, catId = "", accountId = "chk", more = {}) => { if (date <= today) txns.push({ id: "t" + k++, tellerId: "sf:" + k, date, kind, amount: Math.round(amount * 100) / 100, note, catId, accountId, ...more }); };
  const SHOPS = { groc: [["SUPERMARKET #0442", 58], ["CORNER STORE", 12], ["FARMERS MARKET", 24]], eat: [["NOODLE HOUSE", 26], ["COFFEE CART", 6], ["TACO TRUCK", 17], ["PIZZA BY THE SLICE", 14]], gas: [["GAS STATION 118", 38]], fun: [["CINEMA 12", 15], ["GAME STORE", 30], ["CONCERT TICKETS", 64]], shop: [["THRIFT STORE", 18], ["SHOE OUTLET", 52]] };
  for (let d = start; d <= today; d = addDays(d, 1)) {
    const w = weekday(d);
    if (w === 6 || (w === 3 && r() < 0.5)) { const s = pick(SHOPS.groc); put(d, "out", s[1] * (0.7 + r() * 0.8), s[0], "groc"); }
    if (r() < 0.32) { const s = pick(SHOPS.eat); put(d, "out", s[1] * (0.7 + r() * 0.7), s[0], "eat"); }
    if (w === 1 && r() < 0.75) put(d, "out", 34 + r() * 9, "GAS STATION 118", "gas");
    if (r() < 0.05) { const s = pick(SHOPS.fun); put(d, "out", s[1], s[0], "fun"); }
    if (r() < 0.03) { const s = pick(SHOPS.shop); put(d, "out", s[1], s[0], "shop"); }
    if (d === dayIn(month(d), 1) || d === dayIn(month(d), 15)) put(d, "in", 1950, "ACME STUDIO PAYROLL");
  }
  for (let m = month(start); m <= month(today); m = nextMonth(m)) {
    put(dayIn(m, 1), "out", 1050, "RIVERSIDE APARTMENTS RENT", "rent"); put(dayIn(m, 3), "out", 45, "PRAIRIE WIRELESS", "util"); put(dayIn(m, 9), "out", 138, "SAFE HARBOR INSURANCE", "util");
    put(dayIn(m, 18), "out", 60, "LANTERN INTERNET", "util"); put(dayIn(m, 12), "out", 25, "IRON GYM", "subs"); put(dayIn(m, 6), "out", 11.99, "STREAMBOX.COM 4471", "subs"); put(dayIn(m, 22), "out", 2.99, "CLOUD LOCKER 200GB", "subs");
    put(dayIn(m, 16), "xfer", 150, "TRANSFER TO SAVINGS", "", "chk", { dir: -1 }); put(dayIn(m, 16), "xfer", 150, "TRANSFER FROM CHECKING", "", "sav", { dir: 1 });
  }
  put(addDays(today, -2), "out", 19.5, "SQ *STAND NO 9"); put(addDays(today, -5), "out", 42, "BLUE DOOR LLC");
  txns.sort((a, b) => a.date.localeCompare(b.date));
  const history = Array.from({ length: 9 }, (_, i) => { const cash = 6100 + i * 380 + (i % 3) * 300, inv = 7600 + i * 520, later = 13000 + i * 580, debts = 5200 - i * 150, assets = cash + inv + later; return { date: dayIn(nextMonth(month(today), i - 9), 28), assets, debts, nw: assets - debts, ...(i > 3 ? { by: { cash, invested: inv, later, things: 0 } } : {}) }; });
  return {
    _rev: 1, lastSync: today + "T11:00:00.000Z", simplefin: [{ id: "c1", accessToken: "secret", institution: "Demo", added: start }],
    accounts: [["chk", "Everyday Checking", "Checking", 1486.2], ["sav", "Savings", "Savings / HYSA", 7714], ["brk", "Index funds", "Brokerage", 11830], ["ira", "Roth IRA", "IRA / Roth", 17640], ["cc", "Blue card", "Credit card", 212.4], ["car", "Car loan", "Auto loan", 3650]].map(([id, name, type, balance]) => ({ id, tellerId: "sf:" + id, name, type, balance })),
    cats, txns, history, purchases: [], invest: { holdings: [], watch: [] },
    recurring: [["b1", "Riverside Apartments", "rent", 1050, 1], ["b2", "Phone", "util", 45, 3], ["b3", "Car insurance", "util", 138, 9], ["b4", "Gym", "subs", 25, 12], ["b5", "Lantern internet", "util", 60, 18]].map(([id, name, catId, amount, day]) => ({ id, name, catId, amount, day, freq: "m", month: 1, watch: true })),
    goals: [{ id: "g1", name: "Emergency fund", target: 9000, current: 0, accountId: "sav", monthly: 150, deadline: "" }],
    events: [["e1", 1, "09:30", "Dentist"], ["e2", 3, "18:00", "Gym with a friend"], ["e3", 5, "19:00", "Dinner with friends"], ["e4", 9, "23:00", "Term paper", true], ["e5", 23, "", "First day of class"], ["e6", 17, "23:00", "Scholarship form", true]].map(([id, n, time, title, due]) => ({ id, date: addDays(today, n), time, title, ...(due ? { due: true } : {}) })),
    career: {
      apps: [
        ["a1", "Fernwood Health", "UX designer", "Interviewing", -24, 8, "Portland", "Phone screen with the team lead"], ["a2", "Lakeside Outfitters", "Product designer", "Applied", -15, 1, "Seattle", "Send times for a call", true], ["a3", "Juniper Bank", "Visual designer", "Applied", -12, 2, "Denver", "Recruiter wrote back", true],
        ["a4", "North Fork Mutual", "Product designer II", "Applied", -3, 0, "Minneapolis"], ["a5", "Riverton College", "Web designer", "Applied", -6, 0, "Milwaukee"], ["a6", "Skylark Air", "UI designer", "Applied", -41, 0, "Portland"],
        ["a7", "Ridge & Rowe", "Interior designer", "Target", null, 6, "Seattle", "Closes"], ["a8", "Old Mill Foods", "Graphic designer", "Rejected", -50, 0, "Cleveland"], ["a9", "Copperline", "UX researcher", "Interviewing", -30, -2, "Chicago", "Second interview"],
      ].map(([id, company, role, status, sent, next, city, nextNote, talking]) => ({ id, company, role, status, dateApplied: sent == null ? "" : addDays(today, sent), nextDate: next ? addDays(today, next) : "", nextNote: nextNote || "", talking: !!talking, city, locationType: "Onsite", link: "https://jobs.example.com/" + id, notes: "", comp: 62000, compEst: true, extrasPct: 5, cat: "enterprise", window: "" }))
        .concat(["Big Name One", "Big Name Two", "Big Name Three"].map((company, i) => ({ id: "seed" + i, company, role: "Design, target", status: "Target", dateApplied: "", nextDate: "", city: "", link: "", notes: "", window: "" }))),
      settings: { resume: "Sam Rivers\nDesign intern, Acme Studio   June 2026 – Sept. 2026\nFigma, Illustrator, typography, user research, prototyping, HTML, CSS\nB.A. Graphic Design, expected June 2028", jobFamilies: ["design"], partner: { on: true, name: "Robin", kinds: ["teaching"] }, applyProfile: { name: "Sam Rivers", email: "sam@example.com" },
        certs: [{ id: "c1", code: "", name: "Accessibility Basics", status: "passed", passedDate: "2025-04-12" }, { id: "c2", code: "", name: "Motion Design", status: "studying", done: 6, of: 10 }, { id: "c3", code: "", name: "UX Certificate", status: "scheduled", examDate: addDays(today, 33), done: 2, of: 8 }],
        applyQueue: [{ id: "qdemo1a", jobId: "gone", company: "Juniper Ridge", title: "UX designer", url: "https://jobs.example.com/q1", location: "Raleigh, NC", state: "blocked", note2: "Asks for your GPA", letter: "", added: 1 }] },
    },
    work: {
      projects: [
        ["p1", "Atlas", "active", "sam-rivers-example/atlas", "Connect the new look to real data", 7, 9], ["p2", "Harbor", "active", "sam-rivers-example/harbor", "Write the sign-in tests", 5, 8], ["p3", "Recipe box", "active", "", "Import from a photo", 6, 22], ["p4", "Plant tracker", "done", "", "", 9, 9], ["p5", "Lantern", "back", "", "Pick it up after the recipes ship", 3, 9], ["p6", "A weather station", "dream", "", "", 0, 0],
      ].map(([id, name, status, repo, next, a, b]) => ({ id, name, status, repo, next, alloc: 20, tracks: b ? [{ name: "First release", items: Array.from({ length: b }, (_, i) => ({ t: "Piece " + (i + 1), done: i < a, ...(i === a - 1 ? { at: addDays(today, -1) } : {}) })) }] : [] })),
      goals: [{ id: "w1", projectId: "p1", t: "Show it to a friend", date: addDays(today, -2), done: false }, { id: "w2", projectId: "p2", t: "Let ten people try it", date: addDays(today, 26), done: false }, { id: "w3", projectId: "p3", t: "Share it with family", date: addDays(today, 60), done: false }],
      notes: [], usage: [], launchpad: [], repos: [], resetDow: 0,
      ideas: [{ id: "i1", t: "A photo of a receipt becomes a budget line", on: addDays(today, -3) }, { id: "i2", t: "Print a week as a shopping list", on: addDays(today, -9) }],
      sessions: { fetchedAt: today + "T10:00:00.000Z", repos: [
        { repo: "sam-rivers-example/atlas", base: "main", branches: [{ branch: "claude/new-look", url: "https://github.com/sam-rivers-example/atlas/tree/claude/new-look", aheadBy: 4, lastCommit: "Bills know when they were paid", lastCommitAt: today + "T09:10:00Z", pr: { number: 12, state: "open", url: "https://github.com/sam-rivers-example/atlas/pull/12" }, merged: false }],
          commits: [[-6, "Clouds"], [-6, "River"], [-5, "Sign-in form"], [-4, "Flights between the places"], [-4, "Lanterns"], [-4, "Reflections"], [-2, "Tabs"], [-1, "Observatory"], [0, "Bills know when they were paid"]].map(([n, t], i) => ({ sha: "a" + i, at: addDays(today, n) + "T18:00:00Z", t })) },
        { repo: "sam-rivers-example/harbor", base: "main", branches: [{ branch: "claude/sign-in", url: "https://github.com/sam-rivers-example/harbor/tree/claude/sign-in", aheadBy: 2, lastCommit: "Tests for the email link", lastCommitAt: today + "T08:00:00Z", pr: null, merged: false }], commits: [[-3, "Email links"], [0, "Tests for the email link"]].map(([n, t], i) => ({ sha: "n" + i, at: addDays(today, n) + "T17:00:00Z", t })) }] },
    },
    life: {
      trips: [{ id: "tr1", n: "Weekend at the lake", on: addDays(today, 12), todo: [["d1", "Book the cabin", true], ["d2", "Ask for Friday off", false], ["d3", "Find someone to feed the cat", false], ["d4", "Make a playlist for the drive", false]].map(([id, t, done]) => ({ id, t, done })) }],
      nights: [{ id: "n1", t: "Mini golf, loser buys ice cream" }, { id: "n2", t: "Cook something neither of us has made" }, { id: "n3", t: "The late show at the old cinema" }],
      habits: [["h1", "Gym", 0.5], ["h2", "Read before bed", 0.85], ["h3", "Study an hour", 0.6]].map(([id, n, p]) => ({ id, n, days: Object.fromEntries(Array.from({ length: 28 }, (_, i) => [addDays(today, i - 27), r() < p ? 1 : 0]).filter((x) => x[1])) })),
      shelf: [["Read", "The long one everybody quotes"], ["Read", "Book two of that series"], ["Play", "The one with the lantern"], ["Watch", "Season one, finally"]].map(([k, t], i) => ({ id: "s" + i, k, t, on: today })),
      upkeep: [["u1", "Oil change", 180, 160], ["u2", "Air filter at home", 90, 84], ["u3", "Back up the laptop", 30, 28], ["u4", "Rotate the tires", 180, 132]].map(([id, n, every, since]) => ({ id, n, every, last: addDays(today, -since) })),
    },
    settings: { theme: "dark", incomeMonthly: 3900, efMonths: 6, expReturn: 5 },
  };
}

/* a day's worth of job boards */
export function board(today) {
  const T = [["UX Designer", "Fernwood Health", "Portland, OR", "entry", "Figma, user research, prototyping"], ["Product Designer I", "Prairie Paper", "Seattle, WA", "entry", "Figma, typography, HTML"], ["Visual Designer", "Juniper Bank", "Denver, CO", "entry", "Illustrator, typography, branding"], ["Web Designer", "Riverton College", "Milwaukee, WI", "entry", "HTML, CSS, Figma"],
    ["Product Designer II", "North Fork Mutual", "Minneapolis, MN", "mid", "Figma, prototyping, user research"], ["Graphic Designer", "Copper Hill Goods", "Cleveland, OH", "entry", "packaging, print"], ["Web Designer, Accounts", "Peartree Systems", "Charlotte, NC", "entry", "CSS, Figma, prototyping"], ["Graphic Designer, new grad", "Ridge & Rowe", "Remote, US", "entry", "Illustrator, client work, typography"], ["UI Designer", "Grove Street Clinic", "Boston, MA", "entry", "Figma, wireframes"], ["Motion Designer, Animator", "Bright Freight", "Buffalo, NY", "mid", "animation, video editing"],
    ["UX Researcher", "Capitol Hill Credit Union", "Des Moines, IA", "entry", "user research, statistics"], ["Product Designer", "Northlight Cloud", "Seattle, WA", "mid", "Figma, HTML, CSS"], ["Principal UX Designer", "Peartree Systems", "Charlotte, NC", "principal", "strategy"], ["Sales Engineer, Design Tools", "Northlight Cloud", "Remote, US", "mid", "sales"]];
  const jobs = T.map(([title, company, location, level, desc], i) => ({ id: "j" + i, title, company, location, level, levelSure: true, levelBasis: "stated", desc, url: "https://jobs.example.com/" + i, posted: addDays(today, -i), firstSeen: addDays(today, -i), remote: /remote/i.test(location), us: true, family: kindOf(title), clearance: false, clearanceNeed: null, yearsReq: level === "mid" ? 2 : null, cat: ["enterprise", "consulting", "financial", "enterprise"][i % 4], comp: 56000 + i * 2000, compEst: i % 2 === 0, ageDays: i }));
  const teach = [["Art Teacher", "Portland, OR"], ["Math Teacher", "Seattle, WA"], ["Reading Tutor", "Denver, CO"], ["Music Teacher", "Minneapolis, MN"], ["Science Teacher", "Boston, MA"], ["Substitute Teacher", "Boston, MA"], ["Librarian", "Milwaukee, WI"], ["Summer School Teacher, seasonal", "Charlotte, NC"]];
  teach.forEach(([title, location], i) => jobs.push({ id: "t" + i, title, company: location.split(",")[0] + " Schools", location, url: "https://schools.example.com/" + i, posted: addDays(today, -i * 3), family: "teaching", level: "entry", levelSure: false, seasonal: /seasonal/i.test(title), us: true, remote: false, clearance: false, clearanceNeed: null, yearsReq: null, cat: "enterprise", comp: null }));
  return { jobs, lastRun: today + "T06:00:00.000Z", sources: {}, added: 0, closed: 0 };
}

/* The same person with a few more years of life on them: loans, a fund or two,
   places they are looking at, a car with some miles on it. The tests above count
   on person() staying as small as it is, so this is only for looking at. */
export function furnished(today) {
  const d = person(today), m = (n, day) => dayIn(nextMonth(month(today), n), day);
  Object.assign(d.accounts.find((a) => a.id === "car"), { balance: 2450, rate: 4.9, minPay: 142 });
  d.accounts.push({ id: "stu", name: "Student loan", type: "Student loan", balance: 1200, rate: 5.5, minPay: 60 });
  Object.assign(d.goals[0], { monthly: 100 });
  d.goals.push({ id: "g2", name: "Moving out", target: 3000, current: 1850, monthly: 50, deadline: m(5, 1) }, { id: "g3", name: "A better desk", target: 260, current: 260, monthly: 0, deadline: "" });
  d.purchases = [{ id: "w1", name: "Headphones", cost: 180, by: "", monthly: 0 }, { id: "w2", name: "A used bike", cost: 640, by: "", monthly: 0 }];
  d.invest = { holdings: [["TOTL", 62.5, 16900], ["WRLD", 70, 5010], ["DIVI", 100, 2890]].map(([symbol, shares, cost], i) => ({ id: "h" + i, symbol, shares, cost })), watch: ["ROBO"] };
  for (const [n, day, amount] of [[-5, 9, 1200], [-3, 22, 2600], [-1, 5, 1900]]) d.txns.push({ id: "c" + n, tellerId: "sf:c" + n, date: m(n, day), kind: "in", amount, note: "BRIGHTLINE LLC CONTRACT", catId: "", accountId: "sav" });
  d.txns.sort((a, b) => a.date.localeCompare(b.date));
  const drive = (km, minutes) => [{ workId: "k1", km, minutes, driving: true }], place = (id, name, address, rent, utilities, legs, more = {}) => ({ id, name, address, label: address, type: "Apartment", rent, utilities, lat: 45.5, lon: -122.6, legs, difficulty: "normal", ...more });
  d.housing = { daysPerWeek: 4, works: [{ id: "k1", name: "the office", address: "100 Main St, Portland, OR", label: "100 Main St, Portland, OR", lat: 45.52, lon: -122.68 }],
    options: [place("o1", "Alder flats", "12 Alder Ave, Portland, OR", 1240, 95, drive(3.1, 8), { notes: "Third floor, no elevator. Cats are fine.", link: "https://homes.example.com/1" }), place("o2", "Elm St house", "8 Creek Rd, Gresham, OR", 980, 170, drive(49, 41), { notes: "Fenced yard." }), place("o3", "Mill St lofts", "300 River Run, Portland, OR", 1460, 60, drive(4.8, 11), { difficulty: "hard" })] };
  d.cars = { current: { year: 2016, make: "Honda", model: "Civic", mileage: 118000, milesPerYear: 13000 }, budget: { mode: "monthly", monthly: 320, aprPct: 6.9, months: 60, down: 2500, maxPrice: 20000 }, prefs: { brands: ["Toyota", "Honda"], models: ["Corolla", "Civic"] },
    options: [["2021", "Toyota", "Corolla", 57000, 16800, "franchise", "Beaverton"], ["2020", "Mazda", "3", 64000, 14900, "independent", "Portland"], ["2019", "Jeep", "Compass", 71000, 19900, "marketplace", "Chicago"]].map(([year, make, model, mileage, price, seller, location], i) => ({ id: "v" + i, year, make, model, trim: "", mileage, price, seller, location, link: "https://cars.example.com/" + i, notes: i === 0 ? "One owner, small dent in the back door." : "" })) };
  const S = d.career.settings;
  S.floorOffer = { company: "Prairie Paper", base: 54000, bonusPct: 4, city: "Des Moines", remote: false };
  S.resumes = [{ slot: 1, label: "Design", text: S.resume, meta: { name: "sam-rivers.pdf", pages: 1, bytes: 84000, uploaded: addDays(today, -24) } }, { slot: 2, label: "Print", text: S.resume, meta: { name: "sam-rivers-print.pdf", pages: 1, bytes: 81000, uploaded: addDays(today, -9) } }];
  S.wins = [[-16, "Redrew 40 icons so they read at small sizes"], [-70, "Ran 12 user interviews and wrote them up in two pages"], [-128, "Made the layout checklist three teams use now"]].map(([n, text], i) => ({ id: "win" + i, date: addDays(today, n), text }));
  Object.assign((d.settings ||= {}), { match: "all", cardsPaid: true, lifeEvents: [["2025-08-16", "Moved into Riverside, third floor"], ["2025-02-14", "First trip out to the lake"], ["2024-05-11", "Bought the car from a neighbor"]].map(([date, text], i) => ({ id: "past" + i, date, text })) });
  d.life.trips.push({ id: "tr0", n: "Camping by the river", on: addDays(today, -96), todo: [] });
  d.life.shelf.push({ id: "sh0", k: "Read", t: "The one with the lighthouse", on: addDays(today, -80), done: addDays(today, -31) });
  d.work.launchpad = [{ id: "lp1", projectId: "p2", text: "The email link test fails when the clock is an hour off. Find out why, fix it, and add a test that would have caught it." }, { id: "lp2", projectId: "p3", text: "Import from a photo: it reads the title fine and mixes up the amounts." }];
  /* what a person with a full calendar and a few repos has as well */
  const md = (n) => addDays(today, n).slice(5), y = Number(today.slice(0, 4));
  d.life.birthdays = [["b1", "Robin", 6, y - 27, "Good tea and a mug", 25], ["b2", "Casey", 19, 0, "", 0], ["b3", "Aunt June", 41, 0, "Garden gloves", 30], ["b4", "Dana", 73, y - 24, "", 40], ["b5", "Alex", 128, 0, "Concert tickets", 60]].map(([id, n, k, year, gift, v]) => ({ id, n, md: md(k), ...(year ? { year } : {}), gift, v }));
  const until = addDays(today, 110), meet = (id, title, days, time) => ({ id, title, date: addDays(today, -10), time, course: title, repeat: { unit: "week", days, until } }), due = (id, course, t, k) => ({ id, title: `${course}: ${t}`, date: addDays(today, k), time: "23:59", due: true, course });
  d.events.push(meet("k1", "Biology", [2, 4], "09:30"), meet("k2", "Economics", [1, 3], "13:00"), due("k3", "Biology", "Lab 1", 8), due("k4", "Biology", "Lab 2", 22), due("k5", "Economics", "Quiz 1", 11), due("k6", "Economics", "Problem set 2", 20));
  const spec = (n, a, b, left = [], over = false) => ({ n, sha: n, a, b, left, ...(over ? { over } : {}) }), S1 = d.work.sessions.repos;
  S1[0].specs = [spec("bills know when they were paid", 6, 9, ["Match the amount", "Say which day", "Undo a wrong match"]), spec("month grid", 11, 11, [], true), spec("sign in form", 7, 7, [], true), spec("trips", 2, 8, ["Pick the days", "Pack list", "Split the cost"])];
  S1[1].specs = [spec("email sign in", 8, 10, ["Expired links", "Resend after a minute"]), spec("dock map", 3, 9, ["Zoom to my boat", "Show the depth", "Tide arrows"]), spec("receipts", 6, 6, [], true)];
  d.work.projects.find((p) => p.id === "p3").repo = "sam-rivers-example/recipe-box";
  S1.push({ repo: "sam-rivers-example/recipe-box", base: "main", branches: [], commits: [[0, "Sort by what is in the fridge"], [-1, "Double a recipe"], [-3, "Step timers"]].map(([n, t], i) => ({ sha: "t" + i, at: addDays(today, n) + (n ? "T19:00:00Z" : "T06:20:00Z"), t })), specs: [spec("cooking mode", 22, 30, ["Bigger text", "Keep the screen on"]), spec("import", 11, 24, ["Read a photo", "Read a link", "Fix the amounts"]), spec("shopping list", 6, 10, ["Group by aisle", "Share it"])] });
  d.work.ideas.push(...[["p1", "Dark blue instead of black"], ["p1", "Too many taps to add a bill"], ["p2", "Works on slow wifi"], ["p2", "Owners can edit their hours"], ["p2", "Test with five people"], ["p3", "Remember who hates olives"], ["p3", "Metric units"], ["p3", "Search is confusing"], ["p3", "Print view"], ["p3", "Rate a recipe"]].map(([projectId, t], i) => ({ id: "f" + i, projectId, t, on: addDays(today, -i), ...(i === 5 ? { done: today } : {}) })));
  const app = d.career.apps.find((a) => a.id === "a1");
  Object.assign(app, { comp: 84000, compEst: false, extrasPct: 6 });
  return d;
}

/* What the outside world would say about them: prices, and where things are. */
export const market = { TOTL: ["Whole market fund", 340.02, 338.4, 9.1], WRLD: ["Rest of the world fund", 78.1, 78.4, 4.2], DIVI: ["Dividend fund", 27.5, 27.4, -2.6], ROBO: ["Robot maker", 112.4, 108.9, 31.5] };
export const trend = (s) => {
  const [, now, , pct] = market[s], r = dice(s.length * 31 + s.charCodeAt(0)), first = now / (1 + pct / 100), l = [];
  for (let i = 0, w = 0; i < 60; i++) { w = w * 0.86 + (r() - 0.5) * now * 0.028; l.push(first + ((now - first) * i) / 59 + w * Math.sin((Math.PI * i) / 59)); }
  return l;
};
