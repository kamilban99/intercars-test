# Intercars E2E Test — Playwright

End-to-end test for [intercars.pl](https://www.intercars.pl) that verifies category product counts and cart price integrity.

\---

## What the test does

The test walks through the following steps:

1. Opens the Intercars homepage and dismisses the cookie banner.
2. Navigates to the full category listing ("Wszystkie → Zobacz wszystkie").
3. Finds the category with the highest product count and opens it.
4. Verifies that the sum of subcategory product counts shown in the sidebar matches the category total (within a 10% tolerance — see [Known limitations](#known-limitations)).
5. Applies a filter on the category page.
6. Randomly picks two products, records their listed prices, and adds them to the cart.
7. Navigates to the cart and confirms that the displayed cart total matches the sum of the two recorded prices.

\---

## Running the test

```bash
npx playwright test --headed
```

\---

## Known limitations

### Cloudflare CAPTCHA — stealth plugin workaround

The site uses Cloudflare bot protection, which triggers a CAPTCHA during automated browsing. The native Playwright browser was being blocked, so the test uses **`puppeteer-extra-plugin-stealth`** to mask automation signals and avoid the challenge.

### No parallel workers

Because the stealth plugin patches the browser at the process level and the site is sensitive to rapid automated traffic (which increases CAPTCHA likelihood), **tests should be run with a single worker**. Running multiple workers in parallel risks triggering bot detection and causing test failures unrelated to the actual test logic.

### Long `waitForTimeout` delays

Several `page.waitForTimeout` calls with 5-second delays are intentional. Removing or shortening them caused the site to block navigation — likely rate-limiting or additional bot-detection heuristics. The delays give the page time to fully settle before the next action is taken.

### 10% tolerance on subcategory product counts

When summing product counts across all subcategories in the sidebar and comparing against the parent category total, a **\~10% error margin is allowed**. This is expected: some products appear in multiple subcategories, so a simple sum of subcategory counts will typically exceed the actual unique product count for the parent category. The tolerance accounts for this overlap without false-failing the assertion.

\---

## Pass/fail criteria

|Step|Assertion|
|-|-|
|Category count|Highest category has at least 1 product|
|Subcategory sum|Within 10% of parent category product count|
|Filter|Applied without error; page reloads cleanly|
|Cart total|Cart-displayed total equals sum of the two individual listing prices (±0.10 PLN)|

The test **passes** when the cart total shown by the system matches the sum of the prices captured from the product listing page at the moment each item was added to the cart.

\---

## Dependencies

```bash
npm install
npx playwright install
npm install playwright-extra puppeteer-extra-plugin-stealth
```

