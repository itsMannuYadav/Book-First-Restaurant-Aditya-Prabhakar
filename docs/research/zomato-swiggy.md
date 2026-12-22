# Zomato and Swiggy orders

Checked in December 2026.

## The short answer

A restaurant can't get order access from Zomato or Swiggy, and neither can we by writing code. It is given to billing software companies that apply for it, or bought through a middleman that already has it. So there are two parts:

| Part | State |
| --- | --- |
| Staff key in an app order | Works |
| Orders arrive by themselves | Receiving side built and tested against a stand-in. **Never connected to the real service.** Needs a contract |

## What staff can do now

Tables → **Zomato or Swiggy order**: tap the dishes, type the order number (last 4 digits are enough) and the total shown in the app.

- It goes to the kitchen screen and prints a ticket headed "Zomato 4251".
- It works without internet, like other orders.
- It warns when the same number was entered in the last 12 hours.
- It never becomes one of our bills, and the database refuses to bill it. Since 1 January 2022 the app must charge and pay the 5% GST on restaurant orders it takes, and it gives the guest the invoice ([Circular 167/2021](https://gstcouncil.gov.in/sites/default/files/2024-06/circular-167-2021-gst.pdf)). Billing it here would pay that GST twice.
- Reports show these orders apart from the money received, with a file to check against the app's payouts. The restaurant still has to declare these sales in its own GST return, in a separate row (GSTR-3B 3.1.1). Its accountant should confirm how.

This is still typing, for every order. Fine for ten orders a day. Not fine for sixty.

## Ways to get orders sent to us

| Way | What we know |
| --- | --- |
| [UrbanPiper](https://api-docs.urbanpiper.com/downstream) | One connection for both apps. Its format is public, which is why we built for it. Needs an agreement, test access and a certification. Price not public |
| [Zomato POS Developer Platform](https://ts.yourstory.com/2024/09/zomato-pos-developer-platform-streamlined-faster-integrations) | Opened to billing companies in September 2024, on request. Zomato only |
| Swiggy directly | No public documents found. Goes through its partner team |

Our pick is UrbanPiper: one job instead of two. Ask its price first, because it may cost more than our own plans.

## Switching UrbanPiper on

1. Write to pos.support@urbanpiper.com as a billing software company. Ask for the price per outlet and for test access.
2. In Vercel set `URBANPIPER_BASE_URL` to the address they give (test first, live after certification).
3. For each restaurant, make up a long random secret and run this in Supabase:

   ```sql
   insert into public.channel_accounts (restaurant_id, biz_id, api_user, api_key, webhook_hash)
   values ('<restaurant id>', '<biz id>', '<api username>', '<api key>', encode(sha256('<your secret>'::bytea), 'hex'));
   ```

4. In UrbanPiper's Atlas, set the store's id (`ref_id`) to that restaurant id.
5. In Atlas, add webhooks for *order placed*, *order status update* and *rider status update*. All three go to `https://<our site>/api/channels/urbanpiper`, each with a header `x-mymenu-key` holding the secret.
6. Enter the menu in Atlas. We don't send it.
7. Place test orders in their sandbox, then ask for certification.

## What the connection does

- Orders ring and wait to be accepted, like a guest's order. Accept, ready and handed over are sent back to the app. If the app can't be told, the order doesn't move here and staff are told why.
- The same order sent twice is saved once. A dish we don't know keeps the name the app gave it.
- Shows the pickup code, the rider, orders for later, and cash to collect when the restaurant delivers by itself.
- The order total is food plus packing charges, less the restaurant's own discount, before GST and commission. Check this against a real payout.

## What it doesn't do yet

- Send our menu, prices and sold-out dishes to the apps. The certification may ask for this.
- Reject an order or change its cooking time. Staff do that in the app, and the rejection arrives here.
- Mark a self-delivered order as delivered; it stops at "dispatched".
- Fetch orders missed in a long outage. UrbanPiper tries four times, then stops.
- Work out commission or match payouts.
