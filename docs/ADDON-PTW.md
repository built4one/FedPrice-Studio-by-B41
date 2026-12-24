# The Price to Win add-on

FedPrice works out what a bid costs you. Price to Win estimates what the buyer is likely to pay. They are separate products, and FedPrice works fully without the add-on.

## Where it appears

- In the Price step of a bid, under "Get to a target". FedPrice shows your price against the range, and what it would take to move into it.
- On the Add-ons page, which says whether it is connected.

Nowhere else. If the add-on is slow, down or has no answer, the bid is not affected.

## The contract

`src/lib/addons/ptw/contract.ts` is the whole agreement. FedPrice sends a `TargetQuestion` and the solicitation files, and gets a `TargetRange` back.

| FedPrice sends | FedPrice never sends |
| --- | --- |
| Title, solicitation number, agency, NAICS, state, set-aside | Pay |
| Total hours | Indirect rates |
| Total for travel, materials and other non-labor costs | Profit |
| The solicitation files the person picks | The price |

The answer is a low, target and high price, how strong the evidence is, and a short summary. A null target means there isn't enough evidence. FedPrice shows that as an answer, not as an error.

## Connect Federal Bid Intelligence

`federal-bid-intelligence.ts` in the same folder calls `POST /api/deals/ingest` on that app's backend.

```sh
PTW_ADDON_URL=https://the-backend.example.com       # without /api
PTW_ADDON_WEB_URL=https://the-app.example.com       # optional, adds a link to the full analysis
PTW_ADDON_KEY=                                      # optional, sent as "Authorization: Bearer"
```

**Before you host it:** as of this writing, that backend doesn't check who is calling. Anyone who can reach its address can read its deals, and `PTW_ADDON_KEY` is sent but ignored. Put it on a private network or add a key check first.

Each question also creates a deal in that app, which keeps what it learned from the solicitation.

## Connect a different app

Write a function that returns a `PriceToWinProvider` (a name and an `ask` function), and return it from `connection.ts`. Nothing else in FedPrice changes.

`fedprice-ptw` is a candidate. It has the same account tables, so both apps can share one database. Run its `db/*.sql` files first and FedPrice's `db/001_init.sql` second. The other order fails. It has no API for other programs yet, so it would need one that answers a `TargetQuestion`.
