# Printing without the print window

Tap "Print bill" or "Print KOT" and the slip comes out. The browser no longer asks first.

## Setting it up

Open **Tables** (or **Orders**), press **Printer**, choose the kind of printer and paper width, then **Print a test**. The choice is kept on that phone or computer, not in the account, so the counter and the kitchen can each have their own printer.

| Device | Printer | What to do |
| --- | --- | --- |
| Android phone or tablet, Chrome | Bluetooth | Pair it in the phone's settings, then choose it |
| Android phone or tablet, Chrome | USB cable | Choose it |
| Windows, Chrome | Bluetooth | Pair it in Windows, then choose it |
| Windows, Chrome | USB or network | Make it the default printer and open My Menu with a special icon. The screen gives the line to paste |
| Mac or Linux, Chrome | Bluetooth or USB | Choose it |
| iPhone, iPad, Safari, Firefox | Any | Not possible. The print window stays |

Why Windows is different: Windows keeps USB printers for itself, so a web page can't reach them. Chrome has a start option, `--kiosk-printing`, that prints to the default printer without asking. The icon uses that, with its own Chrome folder, because the option is ignored when another Chrome is already running.

## What prints

- Bills, from Tables and from Billing.
- Kitchen tickets, by hand or by themselves when an order is sent or confirmed.
- The day-end slip, from Reports.

All of it works without internet, except the day-end slip, which needs the numbers from the server.

## When it doesn't print

A message names the table and stays until someone acts: **Try again** or **Print window**. It appears when the printer is off, out of reach, out of paper halfway, or in use by another phone.

## Choices made

- **Slips are sent as a picture.** Receipt printers' own letters have no ₹ and no Hindi, Tamil or other Indian scripts. The cost is a little speed on Bluetooth.
- **Connect, print, let go.** Small Bluetooth printers accept one phone at a time. Letting go after every slip lets all staff share one.
- **"Sent to the printer", not "Printed".** Many cheap printers never answer, so the app can't promise that paper came out.

## Limits

- **Not tried on a real printer.** It was tested with a pretend printer that records every byte, and in real Chrome printing to a PDF. Try each printer model with "Print a test" before relying on it.
- Bluetooth printers of the "Low Energy only" kind are not supported.
- One printer per device. A counter computer can't send bills to one printer and kitchen tickets to another.
- Android needs a recent Chrome. If "Bluetooth printer" is not offered, update Chrome.
- Chrome may forget a Bluetooth printer when it is closed. Then the app asks to choose it again.
- No cash drawer opening.
- A4 bills still use the print window, or "Download PDF".

## Sources

- [Chrome: serial over Bluetooth on the web](https://developer.chrome.com/blog/serial-over-bluetooth)
- [Chromium: Web Serial over Bluetooth on Android](https://groups.google.com/a/chromium.org/g/blink-dev/c/BqUGCcurReE)
- [WebUSBReceiptPrinter: why USB doesn't work on Windows](https://github.com/Meditect/WebUSBReceiptPrinter)
