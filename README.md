# FedPrice

FedPrice finds and prices federal bids for companies without a full-time pricer, and gives pricing departments a faster tool than a shared Excel file.

Enter your company's website and FedPrice lists the open contracts worth a look. Or search every open notice on SAM.gov yourself, see which ones you can bid on, and keep the ones worth pursuing in a pipeline. When you decide to bid, add the solicitation and your costs. FedPrice builds the price, explains every number, checks it the way a Government reviewer would, and writes the files you send. What it is and why is in [docs/PRODUCT.md](docs/PRODUCT.md).

## Run it

Node.js 22 or newer.

```sh
npm install
npm run dev
```

Open http://localhost:3000. The search is at `/find`, the pipeline at `/pipeline`, the sample bid at `/demo` and the rate calculator at `/tools/rates`. Accounts work too: in development they are saved in a small database in `.data`.

```sh
npm run check                        # types, tests, production build
npx tsx scripts/check-exports.ts     # recalculates the Excel files in LibreOffice and compares them with the app
```

The server tests use an in-process Postgres. To run them on a real one, set `TEST_DATABASE_URL` to an empty database that already has `db/001_init.sql`.

## Host it

It runs on Vercel or anywhere Node.js runs. With no settings, the search, the pipeline, the sample bid and the rate calculator work, and what people save stays in their browser. Everything else is switched on by the settings in [.env.example](.env.example).

To turn on accounts:

1. Create a Postgres database, and run the schema as the same database user the app will use: `psql "$DATABASE_URL" -f db/001_init.sql`.
2. Set `DATABASE_URL`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`.
3. Open `/api/health`. It says whether accounts, the AI reader and the Price to Win add-on are on.

On Supabase, use the **session pooler** address. The app sets the schema once per connection, and the transaction pooler doesn't keep it.

## Where information goes

| What | Where it goes |
| --- | --- |
| Solicitation files | Read in the browser. They are not uploaded. |
| Sample bid and rate calculator | Stay in the browser. |
| A company's website address | The server opens the site's public pages, answers with what they say, and keeps nothing. What the person confirms is saved with the company profile. |
| Searches of open notices | Run in the browser. The server sends the whole list and never sees what anyone looks for. |
| Pipeline, quotes and partners without an account | Stay in the browser. After someone signs up, they can move them into the account. |
| Pipeline, quotes and partners with an account | Your database, limited to the signed-in person's company. |
| Requests for quotes | The person's own email program. FedPrice doesn't send them. |
| Words, industry codes, agency and state | USAspending.gov, through your server, when someone looks for ending or past contracts. |
| Saved bids and rates | Your database. Every query is limited to the signed-in person's company. |
| City, state and travel date | GSA, when someone looks up travel rates. |
| Solicitation text | The AI service, only when someone chooses "Read the work with AI". |
| Solicitation files, hours, and the travel and materials total | The Price to Win add-on, only when someone asks it for a range. |

## How the code is laid out

| Path | What is there |
| --- | --- |
| `src/lib/engine` | The pricing math. One pure function, `calculate(bid)`. |
| `src/lib/rates` | Indirect rates from a profit and loss report or from questions. |
| `src/lib/checks` | The reviewer's checks. |
| `src/lib/reader`, `src/lib/documents` | Opens files, and finds facts by pattern matching. The AI part is optional, and code checks each of its quotes against the files. |
| `src/lib/capture` | Finding and pursuing work: search, fit, the questions behind a bid decision, the plan, quotes, change alerts, and the hand-off to a bid. No network or database code. |
| `src/lib/capture/site.ts`, `src/lib/capture/shortlist.ts` | What a company's website says it does, by pattern matching, and the contracts picked from that. |
| `src/lib/server/site.ts` | Opens a website someone typed. It only connects to public addresses, checked at the moment of connecting and again on every redirect. |
| `src/lib/server/notices.ts`, `src/lib/server/awards.ts` | Reads SAM.gov's daily file, and asks USAspending.gov about past contracts. |
| `src/lib/reference`, `src/data` | Wages, thresholds, clauses and small business size limits. |
| `src/lib/export` | Excel workbooks and the Word price narrative. |
| `src/lib/addons` | The add-on contract and the Price to Win adapter. |
| `src/lib/server`, `db` | Accounts, storage and limits. |
| `src/components/workspace` | The bid workspace. |
| `src/components/capture` | Find work, the pipeline and partners. |

## Values to keep current

- `src/lib/reference/thresholds.ts` holds every legal threshold and the date it was last checked. The health and welfare rate changes every summer.
- `src/data/wages.json` is the BLS wage table, rebuilt once a year with `scripts/build-wages.ts`. The steps are at the top of that file.
- `src/data/naics.json` is the industry list with each small business size limit from 13 CFR 121.201. Rebuild it with `scripts/build-naics.ts` when SBA changes a limit.
- `setAsideRule` in `src/lib/capture/fit.ts` lists SAM.gov's set-aside codes and what each one asks for. A code it doesn't know is shown by its SAM.gov name, with a note to check it.
- `src/lib/capture/work.ts` lists the kinds of work agencies buy, the words that mean each one, and its usual industry codes. Search and the website reader both use it. Add a line when a company's work isn't recognized.
- `src/data/work-names.json` holds the Census Bureau's names for each industry code. Rebuild it with `scripts/build-work-names.ts` when the codes change, every five years.
- `src/data/escalation.json` is wage growth from BLS series `CIU2020000000000A`.

## Not built yet

- Websites that show their words only after running scripts, or that turn away automated visits, can't be read. FedPrice says so and asks the person to type what they do.
- Email. New accounts are not verified by email, and a forgotten password needs a link from the workspace owner.
- Alerts by email when a new notice matches a saved search. The count of new ones shows on the Find work page.
- The files attached to a notice are not downloaded. SAM.gov doesn't allow that without its own key, so FedPrice links to them.
- Billing and plans. Until then, invoice customers and give them the `SIGN_UP_CODE`. Turning off a customer who stops paying is a manual change in the database.
- Single sign-on and an audit export, which large companies will ask for.
- The Government's own price template is not filled in automatically. "Copy rates for the Government's template" gives the numbers to paste.
