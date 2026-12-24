/**
 * Writes the exports, recalculates the workbooks in LibreOffice, and compares every number with the engine.
 * Needs LibreOffice: npx tsx scripts/check-exports.ts [folder]
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { calculate } from "../src/lib/engine/calculate";
import { newCost, newLabor, setPeriods, spreadAmount } from "../src/lib/engine/new-bid";
import type { Bid } from "../src/lib/engine/types";
import { narrativeBuffer } from "../src/lib/export/narrative";
import { createWorkbook } from "../src/lib/export/workbook";
import { sampleBid } from "../src/lib/sample";

const out = process.argv[2] ?? mkdtempSync(join(tmpdir(), "fedprice-"));
for (const d of ["bare", "recalculated"]) mkdirSync(join(out, d), { recursive: true });

/** Every branch the engine has: all line item types, covered workers, odd months, an extension, both G&A bases. */
function hard(gaBase: Bid["rates"]["gaBase"]): Bid {
  let b = sampleBid();
  b.rates = { ...b.rates, gaBase, handling: 0.0375, fringe: 0.31873, ga: 0.12991 };
  b.terms = { ...b.terms, escalation: 0.0325, profitLabor: 0.0725 };
  b.clins = [...b.clins, { id: "c3", number: "0003", title: "Surge", type: "tm" }, { id: "c4", number: "0004", title: "Research", type: "cost" }, { id: "c5", number: "0004", title: "Travel at cost", type: "passthrough" }];
  b = setPeriods(b, [{ id: "p0", name: "Base", kind: "base", months: 7 }, { id: "p1", name: "Option 1", kind: "option", months: 12 }, { id: "p2", name: "Option 2", kind: "option", months: 18 }, { id: "px", name: "Extension", kind: "extension", months: 6 }]);
  b.labor.push(
    newLabor(b, "Janitor", { covered: { occupation: "Janitor", wage: 18.11, healthWelfare: 5.92 }, pay: 18.37, payOrigin: "yours" }),
    newLabor(b, "Surge engineer", { clinId: "c3", pay: 71.33, payOrigin: "yours" }),
    newLabor(b, "Scientist", { clinId: "c4", pay: 83.17, payOrigin: "yours" }),
    newLabor(b, "Lab partner", { clinId: "c4", who: "subcontractor", company: "Partner", pay: 133.37, payOrigin: "yours" }),
    newLabor(b, "Nobody yet", { hours: {} }),
  );
  b.costs.push(
    newCost(b, "material", "Cable", { clinId: "c3", amounts: spreadAmount(b, 3333.33) }),
    newCost(b, "subcontract", "Cabling firm", { amounts: spreadAmount(b, 12345.67), escalate: true }),
    newCost(b, "other", "Set by the Government", { fixedByGovernment: true, amounts: spreadAmount(b, 25000) }),
    newCost(b, "travel", "Trips at cost", { clinId: "c5", amounts: spreadAmount(b, 9999.99) }),
    newCost(b, "equipment", "Lab bench", { clinId: "c4", amounts: { p0: 8123.45 } }),
  );
  return b;
}

const cases: Record<string, Bid> = { sample: sampleBid(), hard: hard("total_cost"), "hard-value-added": hard("value_added") };
for (const [name, bid] of Object.entries(cases)) {
  for (const kind of ["full", "prices"] as const) {
    writeFileSync(join(out, `${name}-${kind}.xlsx`), new Uint8Array(await createWorkbook(bid, kind).xlsx.writeBuffer()));
    // LibreOffice trusts saved results, so it gets a copy without any and has to work out every cell itself.
    const bare = createWorkbook(bid, kind);
    bare.eachSheet((ws) => ws.eachRow((row) => row.eachCell((cell) => {
      if (cell.type === ExcelJS.ValueType.Formula) cell.value = { formula: cell.formula } as ExcelJS.CellFormulaValue;
    })));
    await bare.xlsx.writeFile(join(out, "bare", `${name}-${kind}.xlsx`));
  }
  writeFileSync(join(out, `${name}.docx`), await narrativeBuffer(bid, true));
}
const files = Object.keys(cases).flatMap((n) => ["full", "prices"].map((k) => join(out, "bare", `${n}-${k}.xlsx`)));
execFileSync("soffice", ["--headless", "--calc", "--convert-to", "xlsx:Calc MS Excel 2007 XML", "--outdir", join(out, "recalculated"), ...files], { stdio: "ignore" });

let compared = 0;
let wrong = 0;
for (const [name, bid] of Object.entries(cases)) for (const kind of ["full", "prices"] as const) {
  const [mine, theirs] = [new ExcelJS.Workbook(), new ExcelJS.Workbook()];
  await mine.xlsx.readFile(join(out, `${name}-${kind}.xlsx`));
  await theirs.xlsx.readFile(join(out, "recalculated", `${name}-${kind}.xlsx`));
  let formulas = 0;
  mine.eachSheet((ws) => ws.eachRow((row) => row.eachCell((cell) => {
    if (cell.type !== ExcelJS.ValueType.Formula) return;
    formulas++;
    const got = theirs.getWorksheet(ws.name)!.getCell(cell.address).result;
    const want = cell.result as number;
    compared++;
    if (typeof got !== "number" || Math.abs(got - want) > (/\$/.test(cell.numFmt ?? "") ? 0.000001 * Math.max(1, Math.abs(want)) : 1e-6 * Math.max(1, Math.abs(want)))) {
      if (wrong++ < 12) console.error(`${name}-${kind} ${ws.name}!${cell.address}: app ${want}, workbook ${JSON.stringify(got)}  =${cell.formula}`);
    }
  })));
  const total = calculate(bid).total.price;
  const ws = theirs.getWorksheet("Price schedule")!;
  const at = ws.getCell(5 + bid.clins.length, 4 + bid.periods.length);
  const shown = Number(at.result);
  if (Math.abs(shown - total) > 0.004) wrong++;
  console.log(`${name}-${kind}: ${formulas} formulas, total ${shown.toFixed(2)} (app ${total.toFixed(2)})`);
}
console.log(wrong ? `${wrong} of ${compared} do not match` : `All ${compared} formulas match the app`);
console.log(`Files are in ${out}`);
process.exit(wrong ? 1 : 0);
