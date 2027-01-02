# Improvement list

"Done" means built and tried in a browser against a local test database. It is not live until deployed.

## Tables and orders

| # | Improvement | Status |
| --- | --- | --- |
| 1 | Every table on one screen, with running total and time seated | Done |
| 2 | All rounds of a table on one bill | Done |
| 3 | Staff take orders on any phone, tablet or computer | Done |
| 4 | Sizes and extras when staff order | Done |
| 5 | Dish search and category buttons | Done |
| 6 | Takeaway and delivery orders with name and phone | Done |
| 7 | Move a table, or join two | Done |
| 8 | Accept guest orders from the table itself | Done |
| 9 | Order shows who took it | Done |
| 10 | Tapping "send" twice never cooks twice | Done |
| 11 | Kitchen ticket prints when staff send an order, if turned on | Done, not tried on a printer |
| 12 | Add all your tables by typing a number | Done |
| 13 | Table areas (AC, terrace) with their own prices | Done, as a percentage per area. A different price per dish per area is not possible |
| 14 | Starters first, mains later | Done |
| 15 | Reservations and waiting list | Done, entered by staff on the Tables page. Guests can't book by themselves |
| 16 | Kitchen screen by station | Done, needs SQL |

## Billing

| # | Improvement | Status |
| --- | --- | --- |
| 17 | Discount, tax and payment in one window | Done |
| 18 | Works out change to return | Done |
| 19 | UPI QR with the exact amount | Done |
| 20 | Give the bill first, take payment later | Done |
| 21 | 80 mm and 58 mm receipts, or A4. The choice is remembered | Done, not tried on a printer |
| 22 | Send the bill on WhatsApp | Done |
| 23 | Rupee bills round to the whole rupee and show it | Done |
| 24 | No GST unless a GST number is entered | Done |
| 25 | Titled "Bill", not "Tax Invoice", when there is no GST | Done |
| 26 | Two people can't bill the same table twice | Done |
| 27 | Cancelling a bill puts its orders back on the table | Done |
| 28 | "This month" used the wrong day near midnight | Fixed |
| 29 | Pay part cash, part UPI | Done, up to 20 payments on a bill |
| 30 | Split a bill between guests | Done: equal shares, or separate bills by dish. One shared dish can't be divided across bills |
| 31 | Optional service charge | Done as tips, noted after payment and never on the bill. The consumer guidelines forbid a service charge on the food bill with GST on the total, and the Delhi High Court (28 March 2025) says even a tip may not be added by default. Restaurants' appeals are pending; no stay as of November 2026 |
| 32 | Credit accounts for regulars | Done, needs SQL |
| 33 | Bills list loads in pages, with search, and totals count every bill | Done |

## Reports

| # | Improvement | Status |
| --- | --- | --- |
| 34 | Sales today on the dashboard | Done |
| 35 | Today, yesterday, 7 days, month, or any dates | Done |
| 36 | Cash, UPI and card totals | Done |
| 37 | Best dishes, busiest hours, day by day | Done |
| 38 | GST totals for the return | Done |
| 39 | Unpaid, voided, cancelled, closed without a bill | Done |
| 40 | Excel file for the accountant | Done |
| 41 | Day-end slip for the thermal printer | Done, not tried on a printer |
| 42 | Sales per waiter | Done, as orders taken by each person |
| 43 | Opening and closing cash count | Done, one drawer per restaurant: [how it works and its limits](cash.md) |
| 44 | Daily report on WhatsApp or email | Email built: needs SQL and a Resend account. WhatsApp not done |
| 45 | Tally export | Done, not yet tried in a real Tally |

## Starting

| # | Improvement | Status |
| --- | --- | --- |
| 46 | New restaurants can go live without waiting | Done, for everyone since 2027-01-02. Approvals are gone |
| 47 | "Go live" button on the dashboard, once dishes are added | Done |
| 48 | Sample dashboard you can really use, no sign-up | Done for Tables and Reports |
| 49 | Open Orders, Billing and Menu in the sample too | Done. In the sample menu, only price and sold out can be changed |
| 50 | Guided first bill after sign-up | Done, as practice with the owner's own dishes; nothing is saved |

## Guests

| # | Improvement | Status |
| --- | --- | --- |
| 51 | Call the waiter, ask for water or the bill | Done, in 10 languages |
| 52 | Call rings on staff phones | Done |
| 53 | Guest sees the whole table's bill | Done, for phones that ordered at the table |
| 54 | Pay online from the phone | Done, up to each restaurant entering its own Razorpay keys |
| 55 | Feedback before the Google review | Done, needs SQL. Every guest still sees the Google link, whatever they rate |

## Staff and safety

| # | Improvement | Status |
| --- | --- | --- |
| 56 | Waiters take orders but can't see or make bills | Done |
| 57 | Waiters can't close a table without a bill | Done |
| 58 | Owner screens translated for all of this | Done for sentences, needs native speakers to check |
| 59 | Ask for a reason when cancelling or discounting | Done, needs SQL |
| 60 | Limit how much discount a cashier can give | Done, needs SQL |
| 67 | Say so when guests can't open the menu | Done: a warning in the dashboard, and a check every 15 minutes that emails the site owner |

## Big gaps

| # | Improvement | Status |
| --- | --- | --- |
| 61 | Keep working without internet | Done for Tables: orders, bills, payments and printing. Devices on one Wi-Fi see each other, needs SQL and a try with real phones. See [offline-billing.md](offline-billing.md) for the limits |
| 62 | Zomato and Swiggy orders | Staff can key them in. Arriving by themselves is built but needs a partner contract: [details](zomato-swiggy.md) |
| 63 | Stock and recipes | Done, without suppliers, purchase orders or batches: [how it works and its limits](stock.md) |
| 64 | Several branches | Done, up to 5, with one shared menu if wanted: [how it works, and its limits](branches.md) |
| 65 | Customer list and loyalty | Done as a list from bills and a stamp card. No points, one-time codes or bulk messages: [how it works and its limits](customers.md) |
| 66 | Print without the browser's print window | Done for Bluetooth, USB (not on Windows) and, with a special icon, any printer on Windows. Not tried on a real printer yet: [how it works and its limits](printing.md) |
