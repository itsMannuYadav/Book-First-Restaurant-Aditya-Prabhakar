# WhatsApp updates for owners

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

## Switch it on

In Vercel, add `WHATSAPP_TOKEN` (a system user token with
`whatsapp_business_messaging`), `WHATSAPP_PHONE_ID` (the phone number **ID**, not
the number) and `CRON_SECRET` (any long random text), then redeploy. Do it after
Meta has approved the templates: until then the WhatsApp box stays hidden.

The two "ending" messages go out once a day, at about 10 in the morning in India.
