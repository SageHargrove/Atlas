/* The four pages and what is on each. A page has a few tabs along its edge, and a
   tab that holds more than one thing has a second, smaller row of names. */
import { month, billsTab, worth } from "./pages/money.js";
import { spending } from "./pages/spending.js";
import { latest } from "./pages/payments.js";
import { growing } from "./pages/growing.js";
import { keep } from "./pages/keep.js";
import { applied, interviews, openings, outbox, both } from "./pages/career.js";
import { offer } from "./pages/offer.js";
import { you } from "./pages/you.js";
import { yard, calls, activity, ideas, prompts } from "./pages/projects.js";
import { ahead, month as monthly, deadlines, recap } from "./pages/calendar.js";
import { birthdays, classes, dates, trips } from "./pages/plans.js";
import { habits, shelf, upkeep } from "./pages/lists.js";
import { homes } from "./pages/homes.js";
import { car } from "./pages/car.js";
import { past } from "./pages/past.js";

/* more: none is what it says when there is nothing on it, wide is one that uses the
   whole width of a big screen, off(view) is when there is no reason to have it */
const P = (id, name, draw, more = {}) => ({ id, name, draw, ...more });
const T = (id, name, ...parts) => ({ id, name, parts });
const page = (name, ...tabs) => ({ name, tabs, parts: tabs.flatMap((t) => t.parts.map((p) => ({ ...p, tab: t.id }))) });
export const PAGES = {
  home: { name: "Atlas", tabs: [], parts: [] },
  money: page("Finances",
    T("overview", "Overview", P("month", "Overview", month, { wide: 1 })),
    T("spending", "Spending", P("spending", "Budgets", spending), P("latest", "Transactions", latest, { none: "Connect your bank to see transactions." })),
    T("bills", "Bills", P("bills", "Bills", billsTab)),
    T("assets", "Assets", P("worth", "Net worth", worth, { none: "Add an account under Overview." }), P("growing", "Investing", growing, { none: "Add an investment or retirement account under Net worth." }), P("keep", "Saving", keep), P("car", "Car", car), P("homes", "Homes", homes))),
  career: page("Career",
    T("jobs", "Jobs", P("openings", "Openings", openings), P("queue", "Queue", outbox, { none: "No jobs yet. Pick some in Openings.", off: (v) => v && !v.career.queue.rows.length }), P("both", "Both of you", both, { off: (v) => v && !v.career.both.on })),
    T("applied", "Applied", P("road", "Applied", applied)),
    T("interviews", "Interviews", P("talks", "Interviews", interviews)),
    T("offers", "Offers", P("offer", "Offers", offer)),
    T("resume", "Resume", P("prep", "Resume", you))),
  projects: page("Projects",
    T("projects", "Projects", P("yard", "Projects", yard, { wide: 1 }), P("calls", "Questions", calls, { off: (v) => v && !v.projects.calls.rows.some((q) => q.from !== "Career") })),
    T("activity", "Activity", P("moved", "Activity", activity)),
    T("ideas", "Ideas", P("ideas", "Ideas", ideas), P("prompts", "Prompts", prompts))),
  calendar: page("Calendar",
    T("month", "Month", P("month", "Month", monthly, { wide: 1 }), P("ahead", "Upcoming", ahead), P("deadlines", "Deadlines", deadlines), P("recap", "Recap", recap)),
    T("classes", "Classes", P("classes", "Classes", classes)),
    T("trips", "Trips", P("trips", "Trips", trips), P("dates", "Date ideas", dates)),
    T("birthdays", "Birthdays", P("birthdays", "Birthdays", birthdays)),
    T("lists", "Lists", P("habits", "Habits", habits), P("upkeep", "Chores", upkeep), P("shelf", "Backlog", shelf), P("past", "Timeline", past))),
};
/* links kept from before there were four pages */
const MOVED = { life: "calendar/trips", "life/together": "calendar/trips", "life/habits": "calendar/habits", "life/shelf": "calendar/shelf", "life/upkeep": "calendar/upkeep", "life/past": "calendar/past", "life/homes": "money/homes", "life/car": "money/car" };
export const nowAt = (path) => MOVED[path] || path;
