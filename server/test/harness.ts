/** A tiny test harness: check() prints ✓/✗, done() exits non-zero when anything failed. */
let failures = 0;

export function check(name: string, ok: boolean, detail: unknown): void {
  if (ok) {
    console.log(`✓ ${name}`);
    return;
  }
  failures += 1;
  console.log(`✗ ${name}`);
  console.log(`   ${JSON.stringify(detail, null, 1)?.slice(0, 1500)}`);
}

export function done(): never {
  console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL OK");
  process.exit(failures ? 1 : 0);
}
