# Customers and loyalty

Built in December 2026.

## Why it is built this way

Petpooja collects the guest's number at billing, gives points per rupee, and asks for a one-time code to spend them ([their description](https://www.petpooja.com/restaurant-loyalty-program)). Their own advice is that a skipped phone field means nothing is collected ([guide](https://blog.petpooja.com/industry-business-guides/restaurant-loyalty-program-guide-indian-owners/)). These are the seller's claims. We found no independent numbers on how much loyalty programs bring in.

So ours adds no work: the phone field that was already on the bill builds the list. Loyalty is a stamp card ("₹100 off after 5 visits"), because staff can explain it in one sentence. Points can't.

## What it does

| Where | What people get |
| --- | --- |
| **At billing**, after typing the number | Name, how often they came, the note ("no onion"), and the reward if it is ready. One tap uses it |
| **On the paid bill** | "3 of 5 visits", also on the WhatsApp bill |
| **Customers page** | Who came how often and spent what, regulars, who hasn't come for a month, search, download for Excel |
| **One guest** | Favourite dishes, latest bills, name, note, whether they agreed to offers, delete their details |

The owner sees everything and sets the reward. Managers see the list. Cashiers only see the guest whose full number they typed. Waiters see nothing.

## How it counts

- The list comes from **paid bills with a phone number**, including old ones. Void a bill and its visit is gone.
- Several bills on one day are one visit.
- Loyalty counts from the day it is switched on. Off and on again starts everyone at zero.
- The bill that uses the reward doesn't count towards the next one. Void it, and the guest has the reward back.
- The database decides whether a reward is due and how much it is. Two tills can't give the same one twice.

## Limits

- **Staff could type their own number** on guests' bills to collect rewards. One visit a day slows it down, nothing stops it: there is no one-time code. Look for a "guest" who comes every day.
- **A reward needs internet**, and can't be used on a bill split into separate bills. Bills made without internet still count as visits once they arrive.
- **WhatsApp goes out one person at a time**, by hand. Sending to many needs WhatsApp's paid business service.
- No points, wallet, birthdays, feedback or gift cards. Petpooja has more here.
- Zomato and Swiggy guests are not included.
- The page shows at most 10,000 guests, latest first.
- Not in the public demo. Not tried in a real restaurant.

## Privacy

India's data protection rules were notified in November 2025. Most sources say the main duties start in May 2027: tell people why you collect their details, ask before using them for offers, and delete them when asked ([DSCI summary](https://www.dsci.in/files/content/knowledge-centre/2025/Insight-Brief-on-DPDP-Rules.pdf), [overview](https://www.mondaq.com/india/privacy-protection/1707558/digital-personal-data-protection-rules-2025-highlights)).

What we have: a box for "said yes to offers" that starts empty, a WhatsApp button only for those guests, and a delete button. Deleting takes the name and number off the list, bills and orders. The name stays on a bill with the customer's GSTIN, and copies already printed, sent or downloaded are out of reach.

What is missing: a written notice for guests. This is not legal advice; ask a lawyer before relying on it.
