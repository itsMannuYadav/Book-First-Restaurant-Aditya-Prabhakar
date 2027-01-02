# WhatsApp reminders for owners

The site can remind an owner on WhatsApp before their offer or trial ends. It
goes only to owners who typed their number on the Plan page, at most once per
offer. Until the steps below are done, the WhatsApp box doesn't show.

## Set up once

1. In [Meta for Developers](https://developers.facebook.com/apps), make a
   Business app and add WhatsApp. Add a phone number that isn't used in the
   WhatsApp app, and a payment method: Meta charges for each marketing message.
2. In WhatsApp Manager → Message templates, create this one:
   - Category: **Marketing**
   - Name: `offer_ending`
   - Language: **English** (`en`, not English US or UK)
   - Body:

     ```
     Hi {{1}}, your My Menu offer is ending soon: {{2}}. It ends on {{3}}. Your QR menu stays free either way.
     ```

   - Samples: `Ravi`, `pay for 1 month, get 2`, `3 Jan, 4:30 pm`
   - Button: Visit website, "See my plan", `https://mymenu.myparaverse.company/plan`
   - Button: the "Stop promotions" quick reply that Meta offers
3. In Business settings → System users, make a token that doesn't expire, with
   `whatsapp_business_messaging`.
4. In Vercel, add `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_ID` (the phone number
   **ID**, not the number), then redeploy. `CRON_SECRET` must be there too.

Reminders go out once a day, at about 10 in the morning in India.
