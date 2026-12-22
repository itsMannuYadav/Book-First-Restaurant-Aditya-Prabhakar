# Billing without internet

## What works

On the **Tables** page: take orders, print kitchen tickets, make bills, take payments, move and close tables. The page also opens and reloads without internet.

Work is saved on that device and sent by itself when the internet is back, in the same order.

## What doesn't, until the internet is back

- **Devices can't see each other.** A waiter's order doesn't reach the cashier or the kitchen screen. Bill from the device that took the order, and print the ticket or tell the kitchen.
- Guests can't order from their phones.
- Everything outside Tables: reports, menu changes, voiding bills, adding tables.
- "Send on WhatsApp" needs a connection too.

## Before the first outage

Each device must open **Tables** once while connected, for about ten seconds. That saves the page and menu, and gives the device its bill numbers. Clearing the browser's data undoes this **and deletes any work not sent yet**.

## Bill numbers

Online bills keep their numbers: `INV-2627-0001`. A device without internet uses its own series: `D1-2627-0001` for device 1. The number on paper is final. GST rules allow more than one series, as long as each is in order and within 16 characters. **Tell your accountant there is more than one series.**

## When something doesn't add up

A bill already given to a guest is never thrown away. It is saved, and listed in Reports under "Check these":

- the same table was billed on two devices
- a payment was recorded twice
- a price or GST setting changed meanwhile
- the paper has another number, because the server's answer got lost

If the server refuses something, it stays on the device with a red notice until someone tries again or removes it.

## Tried

In Chrome against a local test database: connection cut, dead Wi-Fi that never answers, lost answers, reload during an outage, sign-in expiring during an outage, two devices billing one table.

## Not tried

A real thermal printer, a phone or tablet, Safari, or a real outage in a restaurant.
