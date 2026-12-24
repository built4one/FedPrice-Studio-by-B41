/**
 * Builds src/data/wages.json from the yearly tables of the BLS Occupational Employment and Wage Statistics program.
 * Download the national and state ZIP files from https://www.bls.gov/oes/tables.htm and unpack them first.
 * Usage: tsx scripts/build-wages.ts <national .xlsx> <state .xlsx> <year>
 */
import { writeFileSync } from "node:fs";
import ExcelJS from "exceljs";

const SOC: Record<string, string> = {
  "11-1021": "General and operations managers", "11-3021": "Computer and information systems managers", "11-9021": "Construction managers", "11-9041": "Architectural and engineering managers", "11-9111": "Medical and health services managers", "11-9141": "Property and facility managers",
  "13-1020": "Buyers and purchasing agents", "13-1041": "Compliance officers", "13-1051": "Cost estimators", "13-1071": "Human resources specialists", "13-1081": "Logisticians", "13-1082": "Project management specialists", "13-1111": "Management analysts", "13-1121": "Event planners", "13-1151": "Training and development specialists", "13-1161": "Market research analysts", "13-2011": "Accountants and auditors", "13-2051": "Financial analysts",
  "15-1211": "Computer systems analysts", "15-1212": "Information security analysts", "15-1231": "Computer network support specialists", "15-1232": "Computer user support specialists", "15-1241": "Computer network architects", "15-1242": "Database administrators", "15-1244": "Network and systems administrators", "15-1251": "Computer programmers", "15-1252": "Software developers", "15-1253": "Software quality testers", "15-1254": "Web developers", "15-1255": "Web and digital interface designers", "15-1299": "Computer occupations, all other", "15-2031": "Operations research analysts", "15-2041": "Statisticians", "15-2051": "Data scientists",
  "17-1011": "Architects", "17-1022": "Surveyors", "17-2011": "Aerospace engineers", "17-2051": "Civil engineers", "17-2061": "Computer hardware engineers", "17-2071": "Electrical engineers", "17-2072": "Electronics engineers", "17-2081": "Environmental engineers", "17-2111": "Health and safety engineers", "17-2112": "Industrial engineers", "17-2141": "Mechanical engineers", "17-2199": "Engineers, all other", "17-3011": "Drafters", "17-3022": "Civil engineering technicians", "17-3023": "Electrical engineering technicians", "17-3031": "Surveying and mapping technicians",
  "19-1023": "Wildlife biologists", "19-1031": "Conservation scientists", "19-1042": "Medical scientists", "19-2031": "Chemists", "19-2041": "Environmental scientists", "19-3033": "Clinical psychologists", "19-3091": "Anthropologists and archeologists", "19-4031": "Chemical technicians", "19-4042": "Environmental science technicians", "19-5011": "Occupational health and safety specialists",
  "21-1018": "Substance abuse and mental health counselors", "21-1022": "Healthcare social workers", "21-1023": "Mental health social workers", "21-2011": "Clergy", "23-1011": "Lawyers", "23-2011": "Paralegals", "25-1194": "Vocational instructors", "25-2021": "Elementary school teachers", "25-3021": "Self-enrichment teachers", "25-4022": "Librarians", "25-9031": "Instructional coordinators",
  "27-1024": "Graphic designers", "27-3031": "Public relations specialists", "27-3042": "Technical writers", "27-3091": "Interpreters and translators", "27-4011": "Audio and video technicians", "27-4021": "Photographers", "27-4032": "Film and video editors",
  "29-1021": "Dentists", "29-1051": "Pharmacists", "29-1071": "Physician assistants", "29-1122": "Occupational therapists", "29-1123": "Physical therapists", "29-1127": "Speech-language pathologists", "29-1131": "Veterinarians", "29-1141": "Registered nurses", "29-1171": "Nurse practitioners", "29-1215": "Family medicine physicians", "29-1223": "Psychiatrists", "29-1224": "Radiologists", "29-1229": "Physicians, all other", "29-1292": "Dental hygienists", "29-2010": "Clinical laboratory technologists", "29-2034": "Radiologic technologists", "29-2042": "Emergency medical technicians", "29-2052": "Pharmacy technicians", "29-2061": "Licensed practical nurses", "29-2072": "Medical records specialists", "29-9021": "Health information technologists",
  "31-1120": "Home health and personal care aides", "31-1131": "Nursing assistants", "31-9091": "Dental assistants", "31-9092": "Medical assistants", "31-9097": "Phlebotomists",
  "33-1012": "Police supervisors", "33-2011": "Firefighters", "33-3051": "Police officers", "33-9032": "Security guards", "33-3012": "Correctional officers", "35-1011": "Chefs and head cooks", "35-2012": "Cooks, institution and cafeteria", "35-2021": "Food preparation workers", "35-9011": "Dining room attendants",
  "37-1011": "Housekeeping and janitorial supervisors", "37-1012": "Landscaping supervisors", "37-2011": "Janitors and cleaners", "37-2012": "Maids and housekeeping cleaners", "37-2021": "Pest control workers", "37-3011": "Landscaping and groundskeeping workers", "37-3012": "Pesticide handlers, vegetation", "37-3013": "Tree trimmers and pruners", "39-9011": "Childcare workers", "39-9032": "Recreation workers",
  "41-3091": "Sales representatives of services", "43-1011": "Office supervisors", "43-3031": "Bookkeeping clerks", "43-4051": "Customer service representatives", "43-4171": "Receptionists", "43-5031": "Public safety telecommunicators", "43-5021": "Couriers and messengers", "43-5071": "Shipping and receiving clerks", "43-6011": "Executive assistants", "43-6014": "Administrative assistants", "43-9021": "Data entry keyers", "43-9061": "Office clerks, general",
  "45-4011": "Forest and conservation workers", "47-1011": "Construction supervisors", "47-2031": "Carpenters", "47-2051": "Cement masons", "47-2061": "Construction laborers", "47-2073": "Construction equipment operators", "47-2081": "Drywall installers", "47-2111": "Electricians", "47-2141": "Painters, construction", "47-2152": "Plumbers and pipefitters", "47-2181": "Roofers", "47-2211": "Sheet metal workers", "47-2221": "Structural iron and steel workers", "47-4011": "Construction and building inspectors", "47-4021": "Elevator installers and repairers", "47-4041": "Hazardous materials removal workers", "47-4051": "Highway maintenance workers", "47-4071": "Septic and sewer servicers",
  "49-1011": "Mechanics supervisors", "49-2011": "Computer and office machine repairers", "49-2022": "Telecom equipment installers", "49-2094": "Commercial electronics repairers", "49-2098": "Security and fire alarm installers", "49-3011": "Aircraft mechanics", "49-3023": "Automotive technicians", "49-3031": "Diesel mechanics", "49-3042": "Mobile heavy equipment mechanics", "49-9021": "HVAC mechanics", "49-9041": "Industrial machinery mechanics", "49-9051": "Power-line installers", "49-9052": "Telecom line installers", "49-9062": "Medical equipment repairers", "49-9071": "Maintenance and repair workers, general",
  "51-1011": "Production supervisors", "51-2090": "Assemblers and fabricators", "51-4041": "Machinists", "51-4121": "Welders", "51-6011": "Laundry workers", "51-6052": "Tailors and sewers", "51-8021": "Boiler operators", "51-8031": "Water and wastewater treatment operators", "51-9061": "Quality control inspectors", "51-9083": "Ophthalmic laboratory technicians",
  "53-1047": "Transportation supervisors", "53-2012": "Commercial pilots", "53-3032": "Heavy truck drivers", "53-3033": "Light truck drivers", "53-3053": "Shuttle drivers and chauffeurs", "53-5021": "Captains and pilots of vessels", "53-7051": "Forklift operators", "53-7062": "Laborers and material movers", "53-7065": "Stockers and order fillers", "53-7081": "Refuse collectors",
  // Specialists that federal contracts often name as key people.
  "11-3012": "Administrative services managers", "11-9121": "Natural sciences managers", "11-9151": "Social and community service managers", "13-1031": "Claims examiners and investigators", "13-1199": "Business operations specialists", "13-2020": "Property appraisers and assessors", "13-2099": "Financial specialists",
  "15-1221": "Computer and information research scientists", "15-1243": "Database architects", "15-2021": "Mathematicians", "17-2021": "Agricultural engineers", "17-2031": "Bioengineers", "17-2041": "Chemical engineers", "17-2121": "Marine engineers and naval architects", "17-2131": "Materials engineers", "17-2151": "Mining and geological engineers", "17-2161": "Nuclear engineers",
  "17-1021": "Cartographers and photogrammetrists", "17-3024": "Electro-mechanical and mechatronics technicians", "17-3026": "Industrial engineering technicians", "17-3027": "Mechanical engineering technicians",
  "19-1013": "Soil and plant scientists", "19-1022": "Microbiologists", "19-1029": "Biological scientists", "19-1032": "Foresters", "19-1041": "Epidemiologists", "19-2012": "Physicists", "19-2021": "Atmospheric scientists", "19-2032": "Materials scientists", "19-2042": "Geoscientists", "19-2043": "Hydrologists",
  "19-3011": "Economists", "19-3022": "Survey researchers", "19-3034": "School psychologists", "19-3051": "Urban and regional planners", "19-3093": "Historians", "19-4021": "Biological technicians", "19-4061": "Social science research assistants", "19-4071": "Forest and conservation technicians",
  "21-1021": "Child, family and school social workers", "21-1093": "Social and human service assistants", "23-1021": "Hearing officers and adjudicators", "25-2031": "Secondary school teachers", "25-9045": "Teaching assistants", "29-1031": "Dietitians and nutritionists", "29-1041": "Optometrists", "29-1126": "Respiratory therapists", "29-1151": "Nurse anesthetists", "29-2032": "Diagnostic medical sonographers", "29-2055": "Surgical technologists",
  "27-1025": "Interior designers", "27-3043": "Writers and authors", "27-3041": "Editors", "49-9044": "Millwrights", "49-9098": "Repair helpers", "53-2021": "Air traffic controllers", "53-5011": "Sailors and marine oilers",
};
const STATES = ["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY", "PR", "GU", "VI"];

interface Row { area: string; code: string; workers: number; p25: number; p50: number; p75: number }
const HOURS = 2080;

/** BLS gives some jobs, such as teachers and pilots, a yearly figure only. "#" marks pay above the top of its scale. */
async function read(file: string): Promise<Row[]> {
  const rows: Row[] = [];
  let at: Record<string, number> = {};
  for await (const sheet of new ExcelJS.stream.xlsx.WorkbookReader(file, { sharedStrings: "cache", worksheets: "emit", entries: "emit", styles: "ignore", hyperlinks: "ignore" })) {
    for await (const row of sheet) {
      const cells = row.values as unknown[];
      if (!at.OCC_CODE) {
        cells.forEach((c, i) => (at[String(c ?? "").trim().toUpperCase()] = i));
        continue;
      }
      const text = (name: string) => String(cells[at[name]] ?? "").trim();
      const value = (name: string) => Number(text(name).replace(/,/g, "")) || 0;
      const pay = (p: string) => value(`H_${p}`) || value(`A_${p}`) / HOURS;
      if (pay("MEDIAN")) rows.push({ area: text("PRIM_STATE"), code: text("OCC_CODE"), workers: value("TOT_EMP"), p25: pay("PCT25"), p50: pay("MEDIAN"), p75: pay("PCT75") });
    }
    break;
  }
  return rows;
}

const [nationalFile, stateFile, year] = process.argv.slice(2);
if (!nationalFile || !stateFile || !/^20\d\d$/.test(year ?? "")) throw new Error("Usage: tsx scripts/build-wages.ts <national .xlsx> <state .xlsx> <year>");
const [national, byState] = await Promise.all([read(nationalFile), read(stateFile)]);
const cents = (n: number) => Math.round(n * 100) / 100;
const us = new Map(national.map((r) => [r.code, r]));
const occupations = Object.fromEntries(
  Object.entries(SOC).flatMap(([code, title]) => {
    const r = us.get(code);
    return r ? [[code, { title, p25: cents(r.p25 || r.p50 * 0.8), p50: cents(r.p50), p75: cents(r.p75 || r.p50 * 1.3) }]] : [];
  }),
);

/**
 * How pay in a state compares with the nation for the same jobs, weighted by how many people hold each job nationally.
 * The plain state median would not do: Washington, DC looks 80% above the nation mostly because more of its workers are lawyers and managers.
 */
const states = Object.fromEntries(
  STATES.flatMap((s) => {
    const same = byState.filter((r) => r.area === s && r.code in occupations).map((r) => ({ ratio: Math.log(r.p50 / us.get(r.code)!.p50), weight: us.get(r.code)!.workers }));
    if (same.length < 30) return [];
    return [[s, Math.round(1000 * Math.exp(same.reduce((n, x) => n + x.ratio * x.weight, 0) / same.reduce((n, x) => n + x.weight, 0))) / 1000]];
  }),
);
const missing = Object.keys(SOC).filter((s) => !(s in occupations));
console.log("occupations", Object.keys(occupations).length, "of", Object.keys(SOC).length, "missing", missing.join(" ") || "none", "| states", Object.keys(states).length, "of", STATES.length);
if (missing.length > 5 || Object.keys(states).length < STATES.length - 2) throw new Error("Too much is missing, so nothing was saved.");
writeFileSync("src/data/wages.json", JSON.stringify({ source: "BLS Occupational Employment and Wage Statistics", year, nationalMedian: us.get("00-0000")!.p50, occupations, states }, null, 1));
