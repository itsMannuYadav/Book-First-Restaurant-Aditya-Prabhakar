# Stock

Built in December 2026.

## Why it is built this way

Petpooja's stock works through recipes: billing one butter chicken takes 250 g of chicken, 30 ml of cream and so on off the stock ([their description](https://www.petpooja.com/inventory)). That is powerful, and a lot of typing before the first useful answer. We found no independent data on how many small restaurants keep it up.

So ours starts useful with one entry, and recipes are optional.

## What it does

| Step | What the owner gets |
| --- | --- |
| **Count a dish** ("40 plates of biryani") | Each order takes one off. Staff see "6 left". At zero it goes to sold out by itself, and comes back when more is added. A guest can't order more than is left |
| **Add an ingredient** ("10 kg chicken") | What came in, what was thrown away, a warning when it runs low |
| **Add a recipe** | Sales take ingredients off. Shows what a dish costs to make, as a share of its price |
| **Count everything** | Shows what is missing, in rupees. It doesn't show the expected number while counting, or people would just copy it |

Owners and managers can see and change stock. Waiters and cashiers only see how many portions are left.

## How it counts

- Stock goes down when an order is accepted, not when it is billed.
- An order cancelled before it is ready puts its stock back. Once ready, the food is gone.
- If someone switches a dish on or off by hand, that wins.
- If counting stock ever fails, the order still goes through.
- Values use the last buying price, not an average.

## Limits

- **Bills typed by hand under Billing take nothing off.** They have no link to a dish. Neither do orders sent by UrbanPiper, unless its menu uses our dish ids.
- **Orders taken without internet** are counted when they arrive. Counting shelves before they arrive makes the numbers wrong.
- The Stock page itself needs internet.
- "Missing" is only as right as the recipes. Big helpings look the same as theft.
- No suppliers, purchase orders, expiry dates, batches (a gravy made from other ingredients), or moving stock between branches. Petpooja has more here.
- Not in the public demo yet.
- Not tried in a real kitchen.

## A sensible first week

1. Count two or three dishes that run out.
2. Add the five ingredients that cost most.
3. Write recipes for the ten dishes that sell most.
4. Count those five every Sunday night.
