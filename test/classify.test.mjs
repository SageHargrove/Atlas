/* What a bank line means. A card payment shows up twice, once leaving checking and
   once arriving on the card, and must not count as spending or as income. The lines
   are made up; the way banks write them is not. Run: npm test */
import { autoCategorize, buildMerchantMemory, classifyKind, guessType, markTransferPairs, splitByRules } from "../server/bank.js";
import { amountOf, dayOf, readBankFile } from "../client/rules/bankFile.js";
import { act } from "../server/atlas/act.js";
import { rank } from "../server/atlas/career.js";
import { view } from "../server/atlas/view.js";

let pass = 0, fail = 0;
const eq = (label, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) { pass++; console.log("  ok   " + label); } else { fail++; console.log("  FAIL " + label + ": got " + String(a).slice(0, 500) + ", wanted " + String(b).slice(0, 500)); } };

console.log("spending, income, or your own money moving");
for (const [n, amt, type, want] of [
  ["Example Diner 0001", -10, "Checking", "out"], ["Venmo Payment 0000000000001 Web Id: 0000000001", -100, "Checking", "out"], ["Venmo Cashout Ppd Id: 0000000001", 10, "Checking", "in"], ["EXAMPLE CO DIRECT DEP PAYROLL", 1000, "Checking", "in"], ["Example Insurance (recurring)", -100, "Checking", "out"], ["Example Cable Pmnt Ppd Id: 0001", -50, "Checking", "out"],
  ["Online Transfer To Sav ...0000", -100, "Checking", "xfer"], ["Online Transfer From Chk ...0000", 100, "Savings / HYSA", "xfer"], ["EXAMPLE CREDIT CRD AUTOPAY PPD", -100, "Checking", "xfer"], ["Payment to Example card ending in 0000", -100, "Checking", "xfer"], ["Payment to Auto loan ending 0000", -100, "Checking", "xfer"], ["AUTOMATIC PAYMENT - THANK YOU", -100, "Checking", "xfer"],
  ["Payment Thank You - Web", 100, "Credit card", "xfer"], ["Example Shop Refund", 10, "Credit card", "xfer"], ["Example Shop", -10, "Credit card", "out"], ["LATE PAYMENT FEE", -25, "Credit card", "out"],
]) eq(n, classifyKind(amt, type, n), want);

console.log("the two halves of one transfer");
{
  const t = (id, accountId, kind, date, amount, o) => ({ id, tellerId: "b:" + id, accountId, kind, date, amount, catId: "", note: id, ...o });
  const l = [t("a", "chk", "out", "2026-07-20", 500), t("b", "sav", "in", "2026-07-21", 500), t("c", "chk", "out", "2026-07-22", 12, { catId: "x" }), t("d", "chk", "in", "2026-06-01", 500), t("e", "chk", "out", "2026-07-20", 77, { tellerId: undefined })];
  eq("found, and nothing else touched", [markTransferPairs(l), l.map((x) => x.kind)], [2, ["xfer", "xfer", "out", "in", "out"]]);
}

console.log("what it was for");
{
  const C = ["Rent", "Groceries", "Eating out", "Transport", "Utilities", "Subscriptions", "Fun", "Shopping", "Health", "Taxes"].map((name) => ({ id: name, name })), at = (n, mem = {}, cats = C) => autoCategorize(n, cats, mem);
  for (const [n, want] of [["Starbucks 0001", "Eating out"], ["Tst* Corner Chicken", "Eating out"], ["Example Sushi Bar", "Eating out"], ["Costco Whse #0001", "Groceries"], ["Wm Supercenter #0001", "Groceries"], ["Shell Oil 0001", "Transport"], ["Delta Air 0000000000001", "Transport"], ["Netflix.com", "Subscriptions"], ["Etsy.com", "Shopping"], ["Example Health Club", "Health"], ["Example City Of Springfield Water Utility", "Utilities"],
    ["IRS USATAXPYMT PPD ID", "Taxes"], ["TURBOTAX FEE", "Taxes"], ["Irish Goods Example", ""], ["Venmo Payment 0001 Web Id", ""], ["Property Mgmt Example", "Rent"]]) eq(n, at(n), want);
  const mem = buildMerchantMemory([{ kind: "out", catId: "Fun", note: "Starbucks 0002" }, { kind: "out", catId: "Fun", note: "Venmo Payment 999 Web Id" }], C);
  eq("what you said last time wins", at("Starbucks 0003", mem), "Fun"); eq("payments between people don't teach it anything", Object.keys(mem).length, 1);
  eq("a category that isn't there is skipped", at("Costco Whse", {}, C.filter((c) => c.name !== "Groceries")), "");
}
eq("what kind of account", ["Everyday Checking", "High Yield Savings", "Example Visa Card", "Auto Loan 01", "Roth IRA"].map(guessType), ["Checking", "Savings / HYSA", "Credit card", "Auto loan", "Brokerage"]);

console.log("a file from the bank");
eq("days", ["2026-07-04", "7/4/2026", "07/04/26", "13/45/2026", "2026-02-31", ""].map(dayOf), ["2026-07-04", "2026-07-04", "2026-07-04", "", "", ""]);
eq("amounts", ["$1,234.50", "(12.00)", "-3", "5.25-", "8 DR", "pending"].map(amountOf), [1234.5, -12, -3, -5.25, -8, null]);
eq("named columns, quotes and commas", readBankFile('\ufeffDate,Description,Amount\r\n07/04/2026,"Diner, ""The"" Example",-10.50\r\n07/05/2026,Pay,1000\r\n,,total\r\n'), { rows: [{ on: "2026-07-04", n: 'Diner, "The" Example', v: -10.5 }, { on: "2026-07-05", n: "Pay", v: 1000 }], bad: 1 });
eq("two columns for the money, under a few lines of heading", readBankFile("My bank\nAccount,0000\nPosted Date,Payee,Debit,Credit\n2026-07-04,Diner,10.50,\n2026-07-05,Pay,,1000").rows.map((r) => r.v), [-10.5, 1000]);
eq("no names at all", readBankFile('"07/04/2026","-10.50","*","","EXAMPLE DINER"').rows, [{ on: "2026-07-04", n: "EXAMPLE DINER", v: -10.5 }]);
eq("not a bank file", readBankFile("hello there\nthis is a letter").rows, []);

console.log("into the account");
{
  const T = "2026-07-20", d = { settings: { fresh: true } }, see = () => view(d, { today: T, tz: 0, ranked: rank(d, { jobs: [] }) }).money, l = [{ on: "2026-07-04", n: "Starbucks 0001", v: -10 }, { on: "2026-07-05", n: "EXAMPLE PAYROLL", v: 1000 }, { on: "2026-07-06", n: "Housing 0001", v: -1000 }];
  act(d, { type: "bankFile", acc: "", l, flip: false }, T); eq("each line once", [d.txns.length, d.txns.map((t) => t.kind).sort()], [3, ["in", "out", "out"]]);
  const id = d.accounts[0].id; const said = act(d, { type: "bankFile", acc: id, l, flip: false }, T);
  eq("the same file twice adds nothing", d.txns.length, 3); eq("and it says so", said, "Those are all here already");
  for (const n of ["Home", "Car"]) act(d, { type: "addCat", n }, T);
  const [c1, c2] = d.cats; act(d, { type: "addSplit", n: "Housing", v: "250", cat: c2.id, rest: c1.id }, T); eq("a payment that is two things", see().splits.map((x) => [x.n, x.parts[0].v, x.rest]), [["Housing", 250, c1.name]]);
  act(d, { type: "bankFile", acc: id, l: [{ on: "2026-07-18", n: "Housing 0002", v: -1000 }], flip: false }, T); eq("is split as it comes in", d.txns.filter((t) => t.date === "2026-07-18").map((t) => [t.amount, t.catId]).sort((a, b) => a[0] - b[0]), [[250, c2.id], [750, c1.id]]);
  act(d, { type: "bankFile", acc: id, l: [{ on: "2026-07-18", n: "Housing 0002", v: -1000 }], flip: false }, T); eq("and only once", d.txns.filter((t) => t.date === "2026-07-18").length, 2);
  act(d, { type: "dropSplit", i: 0, n: "Housing" }, T); eq("until it isn't", see().splits, []);
}
{
  const row = { tellerId: "b:1", accountId: "chk", date: "2026-07-20", kind: "out", amount: 200, note: "Housing" }; eq("a rule bigger than the payment leaves it alone", splitByRules(row, [{ match: "housing", parts: [{ catId: "a", amount: 300 }], remainderCatId: "b" }]), null);
}
console.log("\n" + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
