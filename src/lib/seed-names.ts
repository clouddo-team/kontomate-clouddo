// The DB seeds default categories and the manual accounts with Bulgarian names (db/kontomate-schema.sql).
// Shown through displayName() they follow the UI language; a renamed or user-made item is shown as typed.
import { t, type MessageKey } from "@/i18n";

const SEED_KEYS: Record<string, MessageKey> = {
  "Храна и супермаркет": "seed.groceries",
  "Ресторанти и кафе": "seed.restaurants",
  "Транспорт и гориво": "seed.transport",
  "Жилище и наем": "seed.housing",
  "Сметки и комунални": "seed.utilities",
  "Телефон и интернет": "seed.phone",
  "Абонаменти": "seed.subscriptions",
  "Здраве": "seed.health",
  "Пазаруване": "seed.shopping",
  "Развлечения": "seed.entertainment",
  "Пътувания": "seed.travel",
  "Образование": "seed.education",
  "Подаръци": "seed.gifts",
  "Такси и комисионни": "seed.fees",
  "Други разходи": "seed.otherExpenses",
  "Заплата": "seed.salary",
  "Допълнителен доход": "seed.extraIncome",
  "Лихви и дивиденти": "seed.interest",
  "Други приходи": "seed.otherIncome",
  "Вътрешен превод": "seed.internalTransfer",
  "Приятели и близки": "seed.friendsFamily",
  "Инвестиции": "seed.investments",
  "Ръчни активи": "seed.manualAssets",
  "Пари в брой": "seed.cash",
  "Ръчно въведени": "seed.manualEntries",
  "По подразбиране": "seed.default",
  "Целият месечен бюджет": "seed.wholeBudget",
  "Злато (грам)": "seed.goldGram",
  "Сребро (грам)": "seed.silverGram",
};

export function displayName(name: string | null | undefined): string {
  if (!name) return "";
  const key = SEED_KEYS[name];
  return key ? t(key) : name;
}

/**
 * An account's name for pickers: displayName, without the " (EUR)" that imports before 27.11.2026 put in the name
 * (the currency is shown next to it anyway).
 */
export function accountLabel(a: { name: string; currency: string }): string {
  const name = displayName(a.name);
  const tail = ` (${a.currency})`;
  return name.endsWith(tail) && name.length > tail.length ? name.slice(0, -tail.length) : name;
}
