import Link from "next/link";
import { ROUTES } from "@/constants/routes";
import { GuidePage, GuideTable } from "@/features/guides/guide-page";
import { HINDI_DISH_COUNT, HINDI_SECTIONS } from "@/features/guides/hindi-dishes";
import { HindiMenuMaker } from "@/features/guides/hindi-menu-maker";
import { pageMetadata } from "@/lib/seo/metadata";
import { articleGraph } from "@/lib/seo/structured-data";

const PATH = ROUTES.toolMenuHindi;
const TITLE = "रेस्टोरेंट मेन्यू लिस्ट हिंदी में";

export const metadata = pageMetadata(PATH, { locale: "hi_IN", article: true });

export default function HindiMenuListPage() {
  return (
    <GuidePage
      path={PATH}
      lang="hi"
      crumb="हिंदी मेन्यू लिस्ट"
      title={TITLE}
      graph={[articleGraph({ path: PATH, headline: TITLE, published: "2027-01-02", language: "hi-IN" })]}
      intro={
        <p>
          ढाबे, होटल या रेस्टोरेंट के मेन्यू कार्ड के लिए <strong>{HINDI_DISH_COUNT} डिश के नाम</strong>, हिंदी और अंग्रेज़ी दोनों में। जो डिश आपके यहाँ
          बनती है उस पर टिक लगाएं, दाम लिखें और मेन्यू A4 कागज़ पर छाप लें। यह फ्री है, अकाउंट नहीं चाहिए।
        </p>
      }
    >
      <nav aria-label="मेन्यू के हिस्से">
        <ul className="flex flex-wrap gap-2 !list-none !pl-0">
          {HINDI_SECTIONS.map((section) => (
            <li key={section.id} className="!mt-0">
              <a href={`#${section.id}`} className="inline-flex min-h-11 items-center rounded-full border border-border bg-card px-4 text-sm !no-underline hover:border-brand/60">
                {section.hi}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <HindiMenuMaker sections={HINDI_SECTIONS} />

      <h2>मेन्यू में क्या-क्या लिखें</h2>
      <ul>
        <li>सबसे ऊपर रेस्टोरेंट का नाम, और नीचे पता और फ़ोन नंबर।</li>
        <li>हर डिश के आगे वेज का हरा या नॉन-वेज का लाल निशान।</li>
        <li>हाफ़ और फुल के दाम अलग-अलग, जैसे “दाल मखनी: हाफ़ ₹__, फुल ₹__”।</li>
        <li>दाम में GST जुड़ा है या अलग से लगेगा, यह एक लाइन में साफ़ लिखें।</li>
        <li>जो डिश रोज़ नहीं बनती, उसके आगे दिन या “उपलब्ध होने पर” लिखें।</li>
      </ul>

      <h2>ये नाम अक्सर गलत छपते हैं</h2>
      <GuideTable label="डिश के नाम की सही वर्तनी">
        <thead>
          <tr>
            <th scope="col">ऐसे लिखें</th>
            <th scope="col">ऐसे नहीं</th>
            <th scope="col">अंग्रेज़ी में</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["कड़ाही पनीर", "कढ़ाई पनीर", "Kadai Paneer"],
            ["दाल मखनी", "दाल मक्खनी", "Dal Makhani"],
            ["कचौड़ी", "कचोरी", "Kachori"],
            ["लच्छा पराठा", "लछा पराठा", "Laccha Paratha"],
            ["इडली", "ईडली", "Idli"],
          ].map(([right, wrong, en]) => (
            <tr key={en}>
              <th scope="row">{right}</th>
              <td>{wrong}</td>
              <td lang="en">{en}</td>
            </tr>
          ))}
        </tbody>
      </GuideTable>
      <p>कढ़ाई का मतलब कपड़े पर होने वाली कढ़ाई है; जिस बर्तन में पनीर बनता है वह कड़ाही है। बोलचाल में कई नाम एक से ज़्यादा तरह से लिखे जाते हैं। जो भी चुनें, पूरे मेन्यू में एक जैसा रखें।</p>

      <h2>कितनी डिश रखें</h2>
      <p>
        पूरी लिस्ट मत छापिए। वही डिश रखें जो आपकी रसोई रोज़ अच्छी बना सकती है। जिन डिश का सामान बार-बार खराब होता है या जो महीने में दो-चार बार ही बिकती हैं,
        उन्हें हटा दें। छोटा मेन्यू पढ़ने में आसान रहता है और ऑर्डर भी जल्दी आता है।
      </p>

      <h2>दाम बदलें तो दोबारा न छापना पड़े</h2>
      <p>
        छपा हुआ मेन्यू दाम बदलते ही पुराना हो जाता है। टेबल पर QR कोड लगा दें तो ग्राहक अपने फ़ोन पर मेन्यू देखता है और आप दाम कभी भी बदल सकते हैं। तरीका यहाँ है:{" "}
        <Link href={ROUTES.guideQrMenuHindi}>मेन्यू कार्ड का QR कोड कैसे बनाएं</Link>। My Menu में मेन्यू हिंदी के साथ 9 और भारतीय भाषाओं में दिख सकता है, और यह फ्री है।
      </p>
      <p>
        बिल पर GST निकालना हो तो <Link href={ROUTES.toolGst} lang="en" hrefLang="en-IN">GST calculator</Link> देखें।
      </p>
    </GuidePage>
  );
}
