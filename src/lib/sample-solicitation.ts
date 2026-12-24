import type { SourcePage } from "./documents/types";

const DOC = "Sample solicitation.pdf";
const page = (n: number, text: string): SourcePage => ({ doc: DOC, page: String(n), text: text.trim() });

/** A made-up solicitation for the sample bid. No real agency, requirement or company is described. */
export const SAMPLE_PAGES: SourcePage[] = [
  page(1, `
SAMPLE DOCUMENT. Written for product demonstration. Not a real solicitation.
Solicitation Number: SAMPLE-27-Q-0100
Issued by: Example Federal Agency, Office of Acquisition
Title: IT Service Desk and Network Support
Offers are due: March 12, 2027, 2:00 PM Eastern Time
NAICS Code: 541513, Computer Facilities Management Services. Size standard: $37.0 million
This acquisition is a 100% total small business set-aside.
The Government intends to award one firm-fixed-price contract. Travel is a separate line item.`),
  page(2, `
SECTION B: PRICES
CLIN 0001 IT service desk and network support, firm-fixed-price, monthly
CLIN 0002 Travel to field offices, firm-fixed-price
Prices must be entered for the base period and every option period.
SECTION F: PERIOD OF PERFORMANCE
The period of performance is a 12-month base period and four 12-month option periods. Work is expected to start on June 1, 2027.
Place of performance: Government offices in Arlington, Virginia.`),
  page(3, `
SECTION C: STATEMENT OF WORK
3.1 The contractor shall staff the service desk from 7:00 AM to 6:00 PM, Monday through Friday, except Federal holidays.
3.2 The current service desk handles about 1,900 tickets a month for 1,450 users.
3.3 The contractor shall provide a full-time on-site project manager. The project manager is key personnel.
3.4 The contractor shall maintain 62 network switches, 140 wireless access points and 48 virtual servers.
3.5 The contractor shall make four trips a year to field offices in Huntsville, Alabama. Each trip is two people for three nights.`),
  page(4, `
SECTION I: CLAUSES INCORPORATED BY REFERENCE
52.217-5 Evaluation of Options
52.217-8 Option to Extend Services
52.217-9 Option to Extend the Term of the Contract
52.219-14 Limitations on Subcontracting
52.222-46 Evaluation of Compensation for Professional Employees
52.232-18 Availability of Funds`),
  page(5, `
SECTION L: INSTRUCTIONS TO OFFERORS
L.4 Price volume. The offeror shall submit the price volume as a separate file from the technical volume.
L.4.1 Prices shall be submitted in Microsoft Excel with working formulas.
L.4.2 The offeror shall provide the labor categories, hours and fully burdened hourly rates that support each firm-fixed price.
L.4.3 The offeror shall state the basis of estimate for travel.
L.4.4 Prices shall remain valid for 120 days after the due date for offers.
SECTION M: EVALUATION
M.2 Award will be made to the offeror whose proposal is the best value, using a tradeoff between technical factors and price. Technical factors are more important than price.
M.5 The total evaluated price is the sum of the base period, all option periods and the six-month extension under FAR 52.217-8.
M.6 The Government will review prices for unbalanced pricing.`),
];
