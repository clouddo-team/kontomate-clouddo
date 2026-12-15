// CoinGecko's API terms (4.3) ask for a visible attribution close to the data it supplies: crypto, gold and
// silver prices (the Price Updater). Shown under the pages that list those prices.
import { tNode } from "@/i18n";

export function PriceAttribution() {
  return (
    <p className="mt-4 text-xs text-muted-foreground">
      {tNode("prices.poweredBy", { brand: (
        <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer" className="tap-target text-primary hover:underline">
          CoinGecko
        </a>
      ) })}
    </p>
  );
}
