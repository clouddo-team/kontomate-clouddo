/**
 * What's new: the release notes shown in the app (page /releases). Newest first. Add an entry with every release
 * users notice: the version from package.json, the date, and short items in all 8 languages.
 * The page also shows the exact build (ddmmyyyyhhmm) from vite.config.ts.
 */
import type { Lang } from "@/i18n";

export type ReleaseKind = "new" | "improved" | "fixed";
export interface ReleaseItem { kind: ReleaseKind; text: Record<Lang, string> }
export interface Release { version: string; date: string; items: ReleaseItem[] }

export const RELEASES: Release[] = [
  {
    version: "0.1.0",
    date: "2026-12-15",
    items: [
      { kind: "new", text: {
        en: "KontoMate is now a free, open-source desktop app for Windows, macOS and Linux. It runs on your computer: no account, no server, no tracking.",
        bg: "KontoMate вече е безплатно приложение с отворен код за Windows, macOS и Linux. Работи на вашия компютър: без акаунт, без сървър, без проследяване.",
        de: "KontoMate ist jetzt eine kostenlose Open-Source-Desktop-App für Windows, macOS und Linux. Sie läuft auf Ihrem Computer: kein Konto, kein Server, kein Tracking.",
        es: "KontoMate es ahora una aplicación de escritorio gratuita y de código abierto para Windows, macOS y Linux. Funciona en su ordenador: sin cuenta, sin servidor, sin rastreo.",
        fr: "KontoMate est désormais une application de bureau gratuite et open source pour Windows, macOS et Linux. Elle fonctionne sur votre ordinateur : pas de compte, pas de serveur, pas de suivi.",
        it: "KontoMate ora è un'app desktop gratuita e open source per Windows, macOS e Linux. Funziona sul tuo computer: nessun account, nessun server, nessun tracciamento.",
        pl: "KontoMate to teraz darmowa aplikacja desktopowa o otwartym kodzie dla Windows, macOS i Linux. Działa na Twoim komputerze: bez konta, bez serwera, bez śledzenia.",
        ro: "KontoMate este acum o aplicație desktop gratuită, cu cod deschis, pentru Windows, macOS și Linux. Rulează pe calculatorul dumneavoastră: fără cont, fără server, fără urmărire.",
      } },
      { kind: "new", text: {
        en: "Your data stays in a folder on your computer, with a backup every day and before every update. Settings → Your data can restore or move it.",
        bg: "Данните ви стоят в папка на компютъра ви, с архив всеки ден и преди всяко обновяване. Настройки → Вашите данни може да ги възстанови или премести.",
        de: "Ihre Daten bleiben in einem Ordner auf Ihrem Computer, mit einer Sicherung jeden Tag und vor jedem Update. Unter Einstellungen → Deine Daten können Sie sie wiederherstellen oder verschieben.",
        es: "Sus datos se quedan en una carpeta de su ordenador, con una copia de seguridad cada día y antes de cada actualización. En Ajustes → Sus datos puede restaurarlos o moverlos.",
        fr: "Vos données restent dans un dossier sur votre ordinateur, avec une sauvegarde chaque jour et avant chaque mise à jour. Réglages → Vos données permet de les restaurer ou de les déplacer.",
        it: "I tuoi dati restano in una cartella sul tuo computer, con un backup ogni giorno e prima di ogni aggiornamento. Da Impostazioni → I tuoi dati puoi ripristinarli o spostarli.",
        pl: "Twoje dane zostają w folderze na Twoim komputerze, z kopią zapasową codziennie i przed każdą aktualizacją. W Ustawienia → Twoje dane możesz je przywrócić lub przenieść.",
        ro: "Datele dumneavoastră rămân într-un folder pe calculator, cu o copie de rezervă în fiecare zi și înainte de fiecare actualizare. Din Setări → Datele dumneavoastră le puteți restaura sau muta.",
      } },
      { kind: "new", text: {
        en: "Connect your bank through your own Enable Banking application, and Binance, Trading 212, Interactive Brokers, Kraken, Coinbase, Bybit or eToro with your own read-only key. Keys stay encrypted on your computer.",
        bg: "Свържете банката си през собствено приложение в Enable Banking, а Binance, Trading 212, Interactive Brokers, Kraken, Coinbase, Bybit или eToro със собствен ключ само за четене. Ключовете остават шифровани на компютъра ви.",
        de: "Verbinden Sie Ihre Bank über Ihre eigene Enable-Banking-Anwendung, und Binance, Trading 212, Interactive Brokers, Kraken, Coinbase, Bybit oder eToro mit Ihrem eigenen Nur-Lese-Schlüssel. Die Schlüssel bleiben verschlüsselt auf Ihrem Computer.",
        es: "Conecte su banco con su propia aplicación de Enable Banking, y Binance, Trading 212, Interactive Brokers, Kraken, Coinbase, Bybit o eToro con su propia clave de solo lectura. Las claves quedan cifradas en su ordenador.",
        fr: "Connectez votre banque via votre propre application Enable Banking, et Binance, Trading 212, Interactive Brokers, Kraken, Coinbase, Bybit ou eToro avec votre propre clé en lecture seule. Les clés restent chiffrées sur votre ordinateur.",
        it: "Collega la tua banca con la tua applicazione Enable Banking, e Binance, Trading 212, Interactive Brokers, Kraken, Coinbase, Bybit o eToro con la tua chiave di sola lettura. Le chiavi restano cifrate sul tuo computer.",
        pl: "Połącz bank przez własną aplikację Enable Banking, a Binance, Trading 212, Interactive Brokers, Kraken, Coinbase, Bybit lub eToro własnym kluczem tylko do odczytu. Klucze zostają zaszyfrowane na Twoim komputerze.",
        ro: "Conectați banca prin propria aplicație Enable Banking, iar Binance, Trading 212, Interactive Brokers, Kraken, Coinbase, Bybit sau eToro cu propria cheie doar pentru citire. Cheile rămân criptate pe calculatorul dumneavoastră.",
      } },
      { kind: "new", text: {
        en: "AI with your own key (OpenRouter, or a local model such as Ollama), and Claude, Codex or Cursor can read your data through the built-in MCP server.",
        bg: "AI със собствен ключ (OpenRouter или локален модел като Ollama), а Claude, Codex или Cursor могат да четат данните ви през вградения MCP сървър.",
        de: "KI mit Ihrem eigenen Schlüssel (OpenRouter oder ein lokales Modell wie Ollama), und Claude, Codex oder Cursor können Ihre Daten über den eingebauten MCP-Server lesen.",
        es: "IA con su propia clave (OpenRouter o un modelo local como Ollama), y Claude, Codex o Cursor pueden leer sus datos con el servidor MCP integrado.",
        fr: "L'IA avec votre propre clé (OpenRouter, ou un modèle local comme Ollama), et Claude, Codex ou Cursor peuvent lire vos données via le serveur MCP intégré.",
        it: "IA con la tua chiave (OpenRouter o un modello locale come Ollama), e Claude, Codex o Cursor possono leggere i tuoi dati tramite il server MCP integrato.",
        pl: "AI z własnym kluczem (OpenRouter lub model lokalny, np. Ollama), a Claude, Codex czy Cursor mogą czytać Twoje dane przez wbudowany serwer MCP.",
        ro: "AI cu propria cheie (OpenRouter sau un model local precum Ollama), iar Claude, Codex sau Cursor vă pot citi datele prin serverul MCP integrat.",
      } },
    ],
  },
];

export const LATEST_VERSION = RELEASES[0].version;
export const BUILD_ID: string = __BUILD_ID__;
