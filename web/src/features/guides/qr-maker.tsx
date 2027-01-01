"use client";

import { useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { menuLink } from "@/features/guides/menu-link";

const WORDS = {
  en: {
    region: "QR code maker",
    label: "Link to your menu",
    hint: "Paste the link to your menu page, PDF or Google Drive file.",
    bad: "That doesn't look like a web link. It should look like example.com/menu",
    download: "Download the QR code",
    waiting: "Your QR code appears here",
    private: "The code is made on your phone or computer. We don't see or store your link, and the code never expires.",
  },
  hi: {
    region: "QR कोड मेकर",
    label: "आपके मेन्यू का लिंक",
    hint: "मेन्यू पेज, PDF या Google Drive फ़ाइल का लिंक यहाँ पेस्ट करें।",
    bad: "यह वेब लिंक नहीं लगता। लिंक example.com/menu जैसा होना चाहिए",
    download: "QR कोड डाउनलोड करें",
    waiting: "आपका QR कोड यहाँ दिखेगा",
    private: "कोड आपके फ़ोन या कंप्यूटर पर ही बनता है। हम आपका लिंक न देखते हैं, न रखते हैं, और कोड कभी एक्सपायर नहीं होता।",
  },
};

export function QrMaker({ lang = "en" }: { lang?: "en" | "hi" }) {
  const words = WORDS[lang];
  const [text, setText] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const link = menuLink(text);
  const bad = Boolean(text.trim()) && !link;

  function download() {
    if (!canvas.current) return;
    const a = document.createElement("a");
    a.download = "menu-qr-code.png";
    a.href = canvas.current.toDataURL("image/png");
    a.click();
  }

  return (
    <section aria-label={words.region} className="grid gap-5 rounded-2xl border border-border bg-card p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
      <div>
        <label className="block">
          <span className="text-sm font-semibold">{words.label}</span>
          <Input type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="https://" value={text} aria-invalid={bad} aria-describedby="qr-hint" onChange={(e) => setText(e.target.value)} className="mt-1.5" />
        </label>
        <p id="qr-hint" aria-live="polite" className={bad ? "mt-2 text-sm text-destructive" : "mt-2 text-sm text-muted-foreground"}>
          {bad ? words.bad : words.hint}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">{words.private}</p>
      </div>
      <div className="flex flex-col items-center gap-3">
        <div className="grid size-48 place-items-center rounded-xl border border-border bg-white p-2">
          {link ? (
            <QRCodeCanvas ref={canvas} value={link} size={1024} level="M" marginSize={4} style={{ width: "100%", height: "100%" }} />
          ) : (
            <span className="px-4 text-center text-sm text-stone-600">{words.waiting}</span>
          )}
        </div>
        <Button type="button" disabled={!link} onClick={download}>
          <Download aria-hidden />
          {words.download}
        </Button>
      </div>
    </section>
  );
}
