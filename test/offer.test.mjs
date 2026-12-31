/* What an offer is actually worth. Two errors are equally easy and both expensive:
   leaving out the benefits, and counting a pension nobody will stay long enough to
   keep. Run: npm test */
import { offerValue, MARKET_PREMIUM } from "../client/rules/careerData.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; console.log("  ok   " + label + " -> " + JSON.stringify(got)); }
  else { fail++; console.log("  FAIL " + label + ": got " + JSON.stringify(got) + ", wanted " + JSON.stringify(want)); }
};
const near = (label, got, want, tol) => {
  if (Math.abs(got - want) <= tol) { pass++; console.log("  ok   " + label + " -> " + Math.round(got)); }
  else { fail++; console.log("  FAIL " + label + ": got " + Math.round(got) + ", wanted ~" + want); }
};

/* made up: a plain base and a few benefits, somewhere dearer than most */
const PLAIN = { base: 50000, bonusPct: 4, matchPct: 3, pensionPct: 8, vestYears: 3,
  premiumPaid: 3000, ptoDays: 20, col: 125 };

console.log("the plain offer:");
const early = offerValue({ ...PLAIN, stayYears: 2 });
const later = offerValue({ ...PLAIN, stayYears: 3 });
near("worth this much all in, leaving before it vests", early.total, 50000 + 2000 + 1500 + 3600 + 10 * (50000 / 260), 1);
near("and this much adjusted for a dearer city", early.adjusted, early.total / 1.25, 1);
eq("the pension is excluded when you'd leave before vesting", early.vests, false);
near("...and it names what you'd forfeit", early.pensionForfeited, 4000, 1);
eq("staying long enough vests it", later.vests, true);
near("which is worth this much more", later.total - early.total, 4000, 1);

console.log("\nthe two errors this exists to prevent:");
/* a nominally higher base that is actually worse */
const higher = offerValue({ base: 53000, premiumPaid: 6600, ptoDays: 10, col: 125 });
eq("a bigger base does not win on its own",
  higher.adjusted < early.adjusted, true);
const muchHigher = offerValue({ base: 75000, premiumPaid: 6600, ptoDays: 10, col: 125 });
eq("but a much bigger one does", muchHigher.adjusted > early.adjusted, true);

/* the first version took `comp` plus one lump `extrasPct`; a saved floor from
   then must not silently vanish, because every comparison goes with it */
console.log("\nthe older saved shape still works:");
const legacy = offerValue({ comp: 40000, extrasPct: 10, col: 110 });
eq("a legacy floor still values", legacy !== null, true);
near("...at base plus the lump", legacy.total, 44000, 400);
eq("...and it doesn't also credit insurance on top", legacy.insurance, 0);
eq("the new shape wins when both are present", offerValue({ base: 90000, comp: 1, col: 100 }).base, 90000);

console.log("\nedges:");
eq("no base, no number", offerValue({}), null);
eq("insurance better than market is worth the gap",
  Math.round(offerValue({ base: 100000, premiumPaid: 0, col: 100 }).insurance), MARKET_PREMIUM);
eq("insurance worse than market is never negative",
  offerValue({ base: 100000, premiumPaid: 99000, col: 100 }).insurance, 0);
eq("PTO below the norm costs you", offerValue({ base: 100000, ptoDays: 5, col: 100 }).ptoDelta < 0, true);
eq("a pension of zero can't be forfeited", offerValue({ base: 100000, pensionPct: 0, stayYears: 1, vestYears: 5, col: 100 }).pensionForfeited, 0);
eq("cost of living is applied, not ignored",
  offerValue({ base: 100000, col: 200, ptoDays: 10 }).adjusted, Math.round(offerValue({ base: 100000, col: 100, ptoDays: 10 }).total / 2));

console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
