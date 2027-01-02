# WhatsApp: updates for owners, bills for guests

Owners who type their number on the Plan page get these four messages. All are
facts about their own account, so Meta can class them as **Utility**, which
costs less than Marketing. Offers go by email only.

Meta's rule: an offer, a discount, or asking someone to renew makes a message
Marketing. Submitting those as Utility again and again gets the whole account
restricted, including the library app that shares it. Don't add any here.

The templates are in the **My ParaVerse** WhatsApp account, which our library app
also uses: ours start with `menu_`. Category Utility, language English (`en`).
Each has the footer `My Menu by My ParaVerse`, and a "Visit website" button
`View plan` to `https://mymenu.myparaverse.company/plan`.
Older versions, without `_v3`, are unused. In the words below, `*bold*` and `_italic_`
are WhatsApp's own marks. Meta turns down a template whose words match an existing one.

### `menu_updates_on_v3`

When an owner adds or changes their number. Image on top: `web/public/whatsapp/updates-on.png`.

```
Hi {{1}} 👋

WhatsApp updates are now *on* for your My Menu account. You will get:

✅ A receipt for every payment
⏰ A message before a trial or paid time ends

_You can switch these off on your Plan page._
```

### `menu_payment_received_v3`

Right after an online payment. Image on top: `web/public/whatsapp/payment-received.png`.

```
Hi {{1}}, we have received your payment. Thank you!

Amount: *{{2}}*
On your plan: *{{3}}*
Payment ID: {{4}}

_Please keep this message for your records._
```

### `menu_trial_ending_v3`

In the last three days of a free trial that isn't paid for.

```
Hi {{1}}, a free trial on your My Menu account is about to end.

Trial of: *{{2}}*
Ends on: *{{3}}*

It will then switch off by itself. Your QR menu stays live, and everything you added stays saved.
```

### `menu_plan_ending_v3`

In the last three days of paid time.

```
Hi {{1}}, paid time on your My Menu account is about to end.

Paid for: *{{2}}*
Ends on: *{{3}}*

Nothing is charged automatically. Your QR menu stays live, and everything you added stays saved.
```

## Switch on updates for owners

In Vercel, add `WHATSAPP_TOKEN` (a system user token with
`whatsapp_business_messaging`), `WHATSAPP_PHONE_ID` (the phone number **ID**, not
the number) and `CRON_SECRET` (any long random text), then redeploy. Do it after
Meta has approved the templates: until then the WhatsApp box stays hidden.

The two "ending" messages go out once a day, at about 10 in the morning in India.

## Bills for guests

Staff send a bill from the bill page or after payment, once the guest agrees. It
comes from our own second number. The bill opens at `/b/<private link>`.

- 100 free a month while table ordering or GST billing is paid for (or given by
  us). In a free trial, 100 in all. Off when the trial ends, back with a plan.
- Packs: 500 for ₹125, 1,000 for ₹250 (25 paise each). They don't expire. Shown as
  a launch offer: the plan is 50 paise later (`MESSAGE_PACKS`).
- A message that fails, or isn't delivered in two days, goes back to the owner.
- Each costs us about 14 paise with GST (`MESSAGE_COST` in
  `web/src/constants/guest-messages.ts`). Check it against Meta's bill.
- The team console shows who sends how much. With the morning run, `ADMIN_EMAILS`
  get an email about anyone who sent 100 or more the day before.

### `menu_guest_bill_v1`

Category Utility, English, footer `My Menu by My ParaVerse`, image on top:
`web/public/whatsapp/your-bill.png`. Button "Visit website", `View bill`,
**Dynamic** address `https://mymenu.myparaverse.company/b/{{1}}`.

```
Thank you for visiting *{{1}}*! 🙏

Bill number: *{{2}}*
Amount: *{{3}}*
Date: {{4}}

_Tap below to see the full bill. Reply STOP to get no more messages here._
```

### Switch it on

1. Run `web/supabase/migrations/20270113000000_guest_whatsapp.sql` in Supabase.
2. In WhatsApp Manager, add a second phone number just for guests.
3. In Vercel add, then redeploy: `WHATSAPP_TOKEN` (the same one),
   `WHATSAPP_GUEST_PHONE_ID` (the second number's **ID**), `WHATSAPP_APP_SECRET`
   (Meta app, Settings, Basic) and `WHATSAPP_VERIFY_TOKEN` (any long random text).
4. Send the second number's reports to
   `https://mymenu.myparaverse.company/api/whatsapp/guests`, with the same verify
   token and the `messages` field. The library app shares the account, so set this as an
   [override for that number](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/override/)
   and leave the app's own address alone.

Until all of it is there, owners see a faded "Coming soon" card they can't press.

## Where the guest's number comes from

- While ordering from the QR menu, a guest can type it under "Get your bill on
  WhatsApp", or after ordering if they skipped it. It is optional, and giving it
  is their agreement. Their own browser remembers it for the next order. They can remove
  it until the table is closed. It shows wherever GST billing is on.
- It is kept in `orders.customer_phone`, and fills the payment screen by
  itself. Staff are told the guest asked.
- Otherwise staff ask, and tick that the guest agreed.
