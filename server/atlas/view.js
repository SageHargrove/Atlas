/* Everything the four pages show, from one data file. */
import { calendarView } from "./calendar.js";
import { careerView } from "./career.js";
import { homeView } from "./home.js";
import { lifeView } from "./life.js";
import { mailView } from "./mail.js";
import { mineView } from "./mine.js";
import { moneyView } from "./money.js";
import { num } from "./days.js";
import { projectsView } from "./projects.js";
import { recapView } from "./recap.js";
import { shape } from "./shape.js";

export function view(raw, { today, tz = 0, ranked }) {
  const d = shape(raw), money = moneyView(d, today);
  return { day: today, rev: d._rev || 0, mine: mineView(d), home: homeView(d, today, money.month), money, career: { ...careerView(d, ranked, today), mail: mailView(d) }, projects: projectsView(d, today, tz), calendar: { ...calendarView(d, today), recap: recapView(d, today, tz) }, life: lifeView(d, today),
    set: { lands: num(d.settings?.incomeMonthly), growth: num(d.settings?.expReturn) || 5, living: num(d.career?.settings?.homeCol) || 100 } };
}
