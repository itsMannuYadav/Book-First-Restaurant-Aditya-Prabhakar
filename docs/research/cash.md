# Opening and closing cash count

Built in December 2026.

## What it does

| Step | What people do | What the app does |
| --- | --- | --- |
| **Open** | Count the drawer and type the total, or type how many notes of each kind | Compares it with what was left last time |
| **During the day** | Note cash taken out (vegetables, gas, staff advance) or put in (change from the bank) | Adds up the bills paid in cash by itself, including the cash part of a split payment |
| **Close** | Count again, say how much stays for tomorrow | Shows "Adds up", "₹50 short" or "₹20 too much", and prints a slip to sign |

The owner's dashboard shows a warning when the last count didn't add up, or when nobody has closed the drawer for a day.

## Who sees what

- **Owner and managers:** everything, including what should be in the drawer right now, earlier counts and the Excel download.
- **Cashiers:** they open, note cash in and out, and close. They don't see what should be there until they have counted. Afterwards they see the result.
- **Waiters:** nothing.

## How it stays honest

- What should be there comes from paid bills. Nobody types it.
- The result is fixed at the moment of counting. Voiding a cash bill afterwards does not make a shortage disappear: it shows as a separate line.
- Cash bills voided during the day are listed too, because that is the usual way to pocket cash.
- An entry made by mistake is crossed out, not deleted, with the name of whoever took it back.
- Only the owner or a manager can have the last count done again, and the first result stays visible.

## Limits

- **One drawer per restaurant.** Two tills with two cashiers share one count, so you can't tell whose drawer was short.
- **A cashier can still work out the amount** by adding up the cash bills on the Billing page. Hiding it stops guessing, not effort.
- **It needs internet.** Bills made without internet count once they arrive. If that is after closing, they show as a separate line.
- **Cash paid while no count is open** is not lost: it is part of what should be there at the next opening.
- It can't see a sale that was never billed. For that, look at "Closed without a bill" in Reports.
- Purchases noted on the Stock page don't take cash out of the drawer by themselves. Note them here too if they were paid from it.
- The page shows the last 62 counts. No calendar, no monthly cash book, no link to a bank or to Tally.
- Notes and coins are the Indian ones.
- Not in the public demo. Not tried in a real restaurant.
