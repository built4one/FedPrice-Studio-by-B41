# What FedPrice is

FedPrice is a pricing desk for federal bids. It takes a company from its own books and a solicitation to a price it can explain and send.

## Who it is for

**Small and medium contractors.** Pricing is one of several jobs for the owner or the capture lead. They don't know what an indirect rate is made of, what the clauses do to the price, or whether a reviewer will reject it. They can't justify a full-time pricer.

**Pricing departments.** They know all of that. Their problem is workbooks that only one person understands, versions passed around by email, and costly tools that are slow to learn.

Both use the same workspace. The difference is depth: the first screen asks only for what is needed, and details open on request.

## What makes it different

1. **It starts from the books.** Most tools ask for your fringe, overhead and G&A rates. FedPrice works them out from a profit and loss report or a few questions, and leaves out costs the Government doesn't allow.
2. **It reads the solicitation without AI.** Dates, periods, line items, hours, set amounts and clauses come from pattern matching in the browser, each with its quote and page. The person approves each one. AI is an optional second pass.
3. **Every price has a receipt.** Any rate opens into pay, fringe, overhead, G&A and profit, with the reason for each.
4. **It checks like a reviewer.** The checks say what is wrong, why it matters and what to do, with the FAR reference.
5. **It shows how to reach a number.** Give it a target and it works out what each change would take on its own, and what it would cost you.
6. **The Excel file is alive.** Every price is a formula, so a reviewer can trace it. A second file has prices only, because a prime contractor should never see a subcontractor's cost build-up.

## What it is not

It doesn't tell you what price will win. That is Price to Win, a separate product offered as an add-on. FedPrice works fully without it, and the add-on never sees pay, rates, profit or price. See [ADDON-PTW.md](ADDON-PTW.md).

## What came from the earlier repositories

Code and data came from one repository. The others shaped what to build and what to leave out.

| Repository | What was used |
| --- | --- |
| `fedprice-ptw` | Code: opening files, choosing which pages to read, accounts and invite links, database setup, the base styles. Data: the BLS wage table, wage growth, and the script that rebuilds the table. |
| `federal-bid-intelligence` | Its public API. The Price to Win add-on connects to it. No code was copied. |
| `Federal-ROM-Pricing-Studio` | The idea of a rough estimate as its own kind of bid. |
| `ProPricerx2-Workbook-App-FedPrice` | The list of jobs a pricing department needs covered: basis of estimate, indirects, review, deliverables. |
| `Federal-Pro-Price-` | Separate treatment of materials and subcontract costs. |
| `fedprice-knowledge` | One made-up solicitation package used for testing, and the rules on sensitive material. Nothing was used from the employer-internal handoff folder. |
| `FedPrice-Argon-Enterprise`, `FedPrice-Competitive-Intel---v1`, `PTW-App---Competitive-Pricing-Intelligence`, `PriceToWin-Public-Federal-Intel-App` | Nothing. They are about competitors and price to win, which belong in the add-on. |

The earlier prototype in this repository was replaced. It is still in the git history.

## Later

In order of value: email and billing, filling in the Government's own price template, bringing in timekeeping and accounting data directly, comparing planned rates with actual ones during the year, and single sign-on for large companies.
