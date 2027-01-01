import Link from "next/link";
import { DEMO_MENU_SLUG, ROUTES } from "@/constants/routes";
import { GuidePage, GuideTable } from "@/features/guides/guide-page";
import { QrMaker } from "@/features/guides/qr-maker";
import { QR_GUIDE_LANGUAGES } from "@/lib/seo/languages";
import { pageMetadata } from "@/lib/seo/metadata";
import { articleGraph } from "@/lib/seo/structured-data";

const PATH = ROUTES.guideQrMenuHindi;
const TITLE = "मेन्यू कार्ड का QR कोड कैसे बनाएं";

export const metadata = pageMetadata(PATH, { languages: QR_GUIDE_LANGUAGES, locale: "hi_IN", article: true });

export default function QrMenuGuideHindi() {
  return (
    <GuidePage
      path={PATH}
      lang="hi"
      crumb="मेन्यू का QR कोड"
      title={TITLE}
      graph={[articleGraph({ path: PATH, headline: TITLE, published: "2027-01-01", language: "hi-IN" })]}
      intro={
        <p>
          अपना मेन्यू इंटरनेट पर रखें, उसका लिंक कॉपी करें, लिंक से QR कोड बनाएं और छापकर टेबल पर लगा दें। यह सब फ्री में हो सकता है। असली सवाल यह है कि{" "}
          <strong>मेन्यू कहाँ रखा जाए</strong>, क्योंकि उसी से तय होता है कि ग्राहक उसे कितनी आसानी से पढ़ेगा और आप दाम कितनी जल्दी बदल पाएंगे।
        </p>
      }
    >
      <p>
        Read this guide <Link href={ROUTES.guideQrMenu} lang="en" hrefLang="en-IN">in English</Link>.
      </p>

      <h2>तीन तरीके</h2>
      <GuideTable label="मेन्यू का QR कोड बनाने के तीन तरीके">
        <thead>
          <tr>
            <th scope="col">मेन्यू कहाँ रहेगा</th>
            <th scope="col">खर्च</th>
            <th scope="col">किसके लिए ठीक</th>
            <th scope="col">दिक्कत</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Google Drive पर PDF या फ़ोटो</th>
            <td>फ्री</td>
            <td>छोटा मेन्यू, जो कम बदलता हो</td>
            <td>ग्राहक को ज़ूम करके पढ़ना पड़ता है। दाम बदलने पर हर बार नई फ़ाइल बनानी होती है।</td>
          </tr>
          <tr>
            <th scope="row">आपकी अपनी वेबसाइट का पेज</th>
            <td>जितना वेबसाइट का खर्च है</td>
            <td>जिनकी वेबसाइट पहले से है</td>
            <td>कोई डिश खत्म हो जाए तो किसी को वेबसाइट बदलनी पड़ेगी।</td>
          </tr>
          <tr>
            <th scope="row">मेन्यू ऐप, जैसे My Menu</th>
            <td>हमारा फ्री है, बाकी के दाम अलग-अलग हैं</td>
            <td>जहाँ दाम या डिश अक्सर बदलते हों</td>
            <td>डिश एक बार टाइप करनी होती हैं, और नया अकाउंट हमारी मंज़ूरी के बाद ही लाइव होता है।</td>
          </tr>
        </tbody>
      </GuideTable>

      <h2>लिंक पहले से है? यहीं QR कोड बनाएं</h2>
      <QrMaker lang="hi" />

      <h2>पहला तरीका: Google Drive पर PDF</h2>
      <ol>
        <li>मेन्यू को PDF में सेव करें। एक कॉलम और बड़े अक्षर फ़ोन पर सबसे आसानी से पढ़े जाते हैं।</li>
        <li>PDF को Google Drive पर अपलोड करें।</li>
        <li>
          <strong>Share</strong> खोलें और <strong>General access</strong> में <strong>Anyone with the link</strong> चुनें। यह न करने पर ग्राहक को मेन्यू की
          जगह साइन-इन का पेज दिखेगा।
        </li>
        <li>लिंक कॉपी करके ऊपर वाले बॉक्स में पेस्ट करें।</li>
      </ol>
      <p>
        दाम बदलें तो दूसरी फ़ाइल अपलोड न करें। नई फ़ाइल का लिंक नया होता है और छपे हुए कोड पुरानी फ़ाइल ही खोलते रहेंगे। Drive में उसी फ़ाइल पर{" "}
        <strong>Manage versions</strong> से नया PDF डालें, तब लिंक वही रहता है।
      </p>

      <h2>दूसरा तरीका: My Menu से लाइव मेन्यू</h2>
      <ol>
        <li>
          <Link href={ROUTES.signup}>फ्री अकाउंट बनाएं</Link> और रेस्टोरेंट का नाम और समय भरें।
        </li>
        <li>कैटेगरी और डिश जोड़ें, साथ में दाम और वेज या नॉन-वेज का निशान। फ़ोटो लगाना ज़रूरी नहीं।</li>
        <li>थीम चुनें और 10 भारतीय भाषाओं में से जो चाहिए, चालू करें।</li>
        <li>हम हर नए रेस्टोरेंट को खुद देखकर मंज़ूरी देते हैं। मंज़ूरी के बाद मेन्यू पब्लिश करें।</li>
        <li>QR कोड डाउनलोड करें, या तैयार टेबल कार्ड छापें। एक A4 पन्ने पर चार कार्ड आते हैं।</li>
      </ol>
      <p>
        इसके बाद फ़ोन से दाम बदलिए, अगला ग्राहक नया दाम देखेगा। छपा हुआ कोड वही रहता है।{" "}
        <Link href={ROUTES.publicMenu(DEMO_MENU_SLUG)}>सैंपल मेन्यू खोलकर देखें</Link> कि ग्राहक को क्या दिखता है।
      </p>

      <h2>QR कोड कितना बड़ा छापें</h2>
      <p>आसान नियम: जितनी दूर से स्कैन होगा, कोड की चौड़ाई कम से कम उसका दसवाँ हिस्सा रखें।</p>
      <GuideTable label="QR कोड छापने का साइज़">
        <thead>
          <tr>
            <th scope="col">कहाँ लगेगा</th>
            <th scope="col">कितनी दूर से स्कैन होगा</th>
            <th scope="col">कम से कम चौड़ाई</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">टेबल स्टिकर या कार्ड</th>
            <td>30 सेमी</td>
            <td>3 सेमी</td>
          </tr>
          <tr>
            <th scope="row">काउंटर स्टैंड</th>
            <td>60 सेमी</td>
            <td>6 सेमी</td>
          </tr>
          <tr>
            <th scope="row">दीवार या शीशे पर पोस्टर</th>
            <td>2 मीटर</td>
            <td>20 सेमी</td>
          </tr>
        </tbody>
      </GuideTable>
      <ul>
        <li>हल्के कागज़ पर गहरे रंग का कोड छापें। गहरे कार्ड पर हल्का कोड कई फ़ोन नहीं पढ़ पाते।</li>
        <li>कोड के चारों ओर की सफ़ेद जगह न काटें। स्कैनर को उसकी ज़रूरत होती है।</li>
        <li>तेज़ रोशनी में चमकदार लैमिनेशन से मैट लैमिनेशन बेहतर स्कैन होता है।</li>
        <li>पास में “मेन्यू के लिए स्कैन करें” लिखें। नेटवर्क कमज़ोर हो तो Wi-Fi का पासवर्ड भी लिख दें।</li>
      </ul>

      <h2>ज़्यादा छापने से पहले जाँच लें</h2>
      <ol>
        <li>एक कोड छापकर टेबल पर रखें।</li>
        <li>एक Android और एक iPhone से स्कैन करें, जिनमें आपका अकाउंट खुला न हो।</li>
        <li>शाम की रोशनी में फिर से स्कैन करके देखें।</li>
        <li>Wi-Fi बंद करके देखें कि मोबाइल डेटा पर मेन्यू कितनी देर में खुलता है।</li>
      </ol>

      <h2>आम सवाल</h2>
      <h3>क्या QR कोड एक्सपायर होता है?</h3>
      <p>
        सीधे QR कोड में सिर्फ़ लिंक होता है, इसलिए लिंक चलता रहेगा तो कोड भी चलेगा। कुछ वेबसाइट ऐसा कोड देती हैं जो पहले उनके पते पर जाता है, और ट्रायल खत्म होने पर वह
        बंद हो सकता है। इस पेज पर बना कोड सीधे आपके लिंक पर जाता है।
      </p>
      <h3>क्या ग्राहक को कोई ऐप चाहिए?</h3>
      <p>नहीं। ज़्यादातर फ़ोन का कैमरा ही लिंक को ब्राउज़र में खोल देता है।</p>
      <h3>क्या ग्राहक QR मेन्यू से ऑर्डर कर सकता है?</h3>
      <p>
        PDF से नहीं। My Menu में टेबल से ऑर्डर करना एक पेड ऐड-ऑन है, जिसे 14 दिन फ्री आज़मा सकते हैं। <Link href={ROUTES.pricing}>दाम देखें</Link>।
      </p>
    </GuidePage>
  );
}
