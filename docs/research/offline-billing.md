# Billing without internet

## What works

On the **Tables** page: take orders, print kitchen tickets, make bills, take payments, move and close tables. The page also opens and reloads without internet.

Work is saved on that device and sent by itself when the internet is back, in the same order.

## What doesn't, until the internet is back

- Guests can't order from their phones.
- Everything outside Tables: reports, menu changes, voiding bills, adding tables.
- "Send on WhatsApp" needs a connection too.

## Devices together

Phones, the counter and the kitchen screen on the **same Wi-Fi** keep seeing each other's orders, bills and payments during an outage. The router must still have power. The yellow notice says how many devices are connected; if it names none, bill from the device that took the order.

- **The devices must have found each other before the internet went.** That takes a few seconds with the dashboard open on both. They can't find each other during an outage.
- **A device that reloads the page, closes it or lets its screen go dark loses its connection** until the internet is back. What it had already received stays on it. The app keeps the screen on during an outage where the browser allows it.
- **Some Wi-Fi networks don't let devices talk to each other** ("AP isolation" or "guest network"). Then this doesn't work, and nothing here can change that. Put the staff devices on the normal network.
- Devices of people who may not see bills only learn that a table was billed, not the amounts.
- If two devices bill one table in the same second, both bills are kept and listed under "Check these", as before.
- When the internet returns, a bill first sends the orders it is for, even if another device took them. The sale still counts for the waiter who took it.
- It needs `20270109000000_device_links.sql`.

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

A real thermal printer, a phone or tablet, Safari, or a real outage in a restaurant. Devices together was tried between two separate Chrome browsers on one computer, not over a real router: **try it once with your own phones before relying on it.** Open Tables on two devices, unplug the router's internet cable but leave it on, and take an order.
