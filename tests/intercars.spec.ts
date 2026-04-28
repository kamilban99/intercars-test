import { test, expect, Page } from '@playwright/test';
import { chromium } from 'playwright-extra';
import StealthPlugin from 'puppeteer-extra-plugin-stealth';
chromium.use(StealthPlugin());
// ── COOKIE HELPER ─────────────────────────────────────────────────────────────
async function dismissCookiesIfPresent(page: Page) {
  const cookieBtn = page.getByRole('button', { name: 'Odrzuć nieistotne' });
  if (await cookieBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
    await cookieBtn.click();
    await expect(cookieBtn).toBeHidden();
    console.log('✅ Cookie banner dismissed');
  }
}

test('Intercars - highest product category, filter, cart price verification', async ({ page }) => {

// ── STEP 1: Navigate  ────────────────────────────────────────


  await page.goto('https://www.intercars.pl');
  await page.waitForLoadState('networkidle');
  await dismissCookiesIfPresent(page);

  // ── STEP 2: Menu → All → See All ─────────────────────────────────────────
  await page.getByRole('link', { name: /Wszystkie/i }).first().click();
  const seeAll = page.getByRole('link', { name: 'Zobacz wszystkie' });
  await expect(seeAll).toBeVisible();
  await seeAll.click();
  await page.waitForLoadState('networkidle');
  await dismissCookiesIfPresent(page);

 
    
  // ── STEP 3: Find category with highest product count ──────────────────────
  await page.waitForTimeout(5000);

  const categoryLinks = page.locator('a:has(> span, > strong), .oferta a, [class*="category"] a, main a').filter({
    hasText: /\(\d[\d\s]*\)/
  });

  await categoryLinks.first().waitFor({ state: 'visible', timeout: 20000 });
  const count = await categoryLinks.count();
  console.log(`Found ${count} category links`);

  let highestCount = -1;
  let highestIndex = 0;
  let highestCategoryName = '';

  for (let i = 0; i < count; i++) {
    const link = categoryLinks.nth(i);
    const text = await link.innerText();
    const match = text.match(/\((\d[\d\s]*)\)\s*$/);
    if (match) {
      const num = parseInt(match[1].replace(/\s/g, ''), 10);
      if (!isNaN(num) && num > highestCount) {
        highestCount = num;
        highestIndex = i;
        highestCategoryName = text.replace(/\(\d[\d\s]*\)\s*$/, '').trim();
      }
    }
  }

  console.log(`✅ Highest category: "${highestCategoryName}" with ${highestCount} products (index ${highestIndex})`);
  expect(highestCount).toBeGreaterThan(0);

  const highestCategoryProductCount = highestCount;

  await categoryLinks.nth(highestIndex).click();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(5000);
  await dismissCookiesIfPresent(page);

  // ── STEP 4: Verify filter menu subcategory counts match step-3 total ──────
  const locatorCandidates = page.locator('.sidebar a, [class*="sidebar"] a, aside a, [class*="filters"] a, aside [role="navigation"] a, aside [class*="kategorie"] a');
  const subcategoryRows = locatorCandidates.filter({ hasText: /\(\d[\d\s]*\)/ });

  await subcategoryRows.first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => undefined);
  let rowCount = await subcategoryRows.count();
  let subcategoryDetails: { name: string; count: number }[] = [];

  if (rowCount > 0) {
    for (let i = 0; i < rowCount; i++) {
      const row = subcategoryRows.nth(i);
      const text = await row.innerText();
      const match = text.match(/\(\s*([\d\s]+)\s*\)/);
      if (match) {
        const num = parseInt(match[1].replace(/\s+/g, ''), 10);
        if (!isNaN(num)) {
          const name = text.replace(/\(\s*[\d\s]+\s*\)/, '').trim();
          subcategoryDetails.push({ name, count: num });
        }
      }
    }
    rowCount = subcategoryDetails.length;
    console.log(`Found ${rowCount} subcategories in sidebar (locator path)`);
  }

  if (rowCount === 0) {
    subcategoryDetails = await page.evaluate(() => {
      const re = /\(\s*([\d\s]+)\s*\)/;
      const nodes = Array.from(document.querySelectorAll('a, li, label, span, div'));
      const out: { name: string; count: number }[] = [];

      function ancestorLooksLikeSidebar(el: Element | null) {
        let cur = el;
        for (let i = 0; i < 6 && cur; i++) {
          const cls = (cur.className || '').toString().toLowerCase();
          const tag = cur.tagName.toLowerCase();
          if (tag === 'aside') return true;
          if (/sidebar|filter|filters|kategorie|oferta/.test(cls)) return true;
          if ((cur.textContent || '').toLowerCase().includes('kategorie')) return true;
          cur = cur.parentElement;
        }
        return false;
      }

      for (const n of nodes) {
        const txt = (n.textContent || '').trim();
        const m = txt.match(re);
        if (m && ancestorLooksLikeSidebar(n)) {
          const num = parseInt(m[1].replace(/\s+/g, ''), 10);
          if (!isNaN(num)) {
            const name = txt.replace(re, '').trim();
            out.push({ name, count: num });
          }
        }
      }
      return out;
    });

    if (!subcategoryDetails || subcategoryDetails.length === 0)
      throw new Error('No subcategory rows found in sidebar (selector may be stale)');
    rowCount = subcategoryDetails.length;
    console.log(`Found ${rowCount} subcategories in sidebar (evaluate fallback)`);
  }

  let sumFromSidebar = 0;
  for (const s of subcategoryDetails) sumFromSidebar += s.count;

  console.log('\nSubcategories found:');
  subcategoryDetails.forEach(s => console.log(`  ${s.name}: ${s.count}`));
  console.log(`\nSum of subcategory counts: ${sumFromSidebar}`);
  console.log(`Expected (from step 3):    ${highestCategoryProductCount}`);

  const diff = Math.abs(sumFromSidebar - highestCategoryProductCount);
  const percent = (diff / highestCategoryProductCount) * 100;
  console.log(`Difference: ${diff} (${percent.toFixed(2)}%)`);
  const tolerance = highestCategoryProductCount * 0.10;
  expect(diff).toBeLessThanOrEqual(tolerance);
  console.log('✅ Subcategory sidebar total matches category product count');

  // ── STEP 5: Apply one available filter ───────────────────────────────────
  const filterCheckbox = page.locator(
    '[class*="filter"] input[type="checkbox"]:not(:checked), [class*="Filter"] input[type="checkbox"]:not(:checked)'
  ).first();
  await filterCheckbox.waitFor({ state: 'visible', timeout: 10000 });
  try {
    await filterCheckbox.click({ force: true });
  } catch (err) {
    console.log('Force click failed; falling back to JS toggle for checkbox');
    await filterCheckbox.evaluate((el: HTMLInputElement) => {
      el.checked = true;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(5000);
  await dismissCookiesIfPresent(page);
  console.log('✅ Filter applied');

 // ── STEP 6: Add 2 products to cart ───────────────────────────────────────
  const addToCartButtons = page.locator('[datatest-id^="tap-item-basket-"]');
  await addToCartButtons.first().waitFor({ state: 'visible', timeout: 30000 });

  const totalButtons = await addToCartButtons.count();
  console.log(`Found ${totalButtons} add-to-cart buttons`);

  const first = Math.floor(Math.random() * totalButtons);
  let second = Math.floor(Math.random() * totalButtons);
  while (second === first) second = Math.floor(Math.random() * totalButtons);
  console.log(`Adding products at indices: ${first}, ${second}`);

  const listingPrices: number[] = [];

  async function getPriceForButton(index: number): Promise<number> {
    const btn = addToCartButtons.nth(index);
    const testId = await btn.getAttribute('datatest-id');
    const suffix = testId?.replace('tap-item-basket-', '');
    const priceEl = page.locator(`[datatest-id="tap-item-product-price-${suffix}"], [datatest-id="tap-item-product-${suffix}"] [datatest-id="tap-item-product-price"]`);

    const count = await priceEl.count();
    if (count > 0) {
      const txt = await priceEl.first().innerText();
      return parseFloat(txt.trim().replace(/[^\d.,]/g, '').replace(',', '.'));
    }

    const allPrices = page.locator('[datatest-id="tap-item-product-price"]');
    const txt = await allPrices.nth(index).innerText();
    return parseFloat(txt.trim().replace(/[^\d.,]/g, '').replace(',', '.'));
  }

  const firstPrice = await getPriceForButton(first);
  listingPrices.push(firstPrice);
  console.log(`Product 1 (index ${first}) listing price: ${firstPrice} PLN`);

  await addToCartButtons.nth(first).click();
  await page.waitForTimeout(5000);
  await dismissCookiesIfPresent(page);

  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b =>
      b.textContent?.includes('Kontynuuj zakupy')
    ) as HTMLElement;
    if (btn) btn.click();
    else throw new Error('Kontynuuj zakupy button not found in DOM');
  });
  await page.waitForTimeout(5000);
  console.log('✅ Added product 1, continuing shopping');

  const secondPrice = await getPriceForButton(second);
  listingPrices.push(secondPrice);
  console.log(`Product 2 (index ${second}) listing price: ${secondPrice} PLN`);

  await addToCartButtons.nth(second).click();
  await page.waitForTimeout(5000);
  await dismissCookiesIfPresent(page);

  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b =>
      b.textContent?.includes('Przejdź do koszyka')
    ) as HTMLElement;
    if (btn) btn.click();
    else throw new Error('Przejdź do koszyka button not found in DOM');
  });

  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(5000);
  await dismissCookiesIfPresent(page);
  console.log(`✅ Added product 2, navigating to cart`);
  console.log(`Listing prices captured: ${listingPrices}`);

   // ── STEP 7: Verify cart prices ────────────────────────────────────────────
  await page.waitForTimeout(5000);

  const expectedTotal = listingPrices.reduce((a, b) => a + b, 0);
  console.log(`\nListing prices: ${listingPrices}`);
  console.log(`Expected total (sum of listing prices): ${expectedTotal} PLN`);

  const summarySelectors = [
    'text=Wartość koszyka',
    ':has-text("Wartość koszyka")',
    '[class*="summary"]',
    '[class*="cart-summary"]',
    '[class*="order-summary"]',
  ];

  let summaryFound = false;
  for (const sel of summarySelectors) {
    try {
      await page.locator(sel).first().waitFor({ state: 'visible', timeout: 5000 });
      summaryFound = true;
      console.log(`✅ Cart summary found via: ${sel}`);
      break;
    } catch {
      console.log(`Selector not found: ${sel}`);
    }
  }

  if (!summaryFound) {
    await page.waitForTimeout(5000);
    console.log('⚠️ Summary selector not found, proceeding after extra wait');
  }

  const cartTotal = await page.evaluate(() => {
    const els = Array.from(document.querySelectorAll('*'));
    const label = els.find(el =>
      el.children.length === 0 && 
      /wartość koszyka/i.test(el.textContent?.trim() || '')
    );
    if (!label) return null;
    const parent = label.parentElement;
    if (!parent) return null;
    const fullText = parent.textContent?.trim() || '';
    const match = fullText.match(/(\d[\d\s]*[.,]\d+)/);
    if (!match) return null;
    return parseFloat(match[1].replace(/\s/g, '').replace(',', '.'));
  });

  console.log(`Wartość koszyka on page: ${cartTotal} PLN`);
  expect(cartTotal).not.toBeNull();
  expect(Math.abs((cartTotal as number) - expectedTotal)).toBeLessThanOrEqual(0.10);
  console.log(`✅ Cart total ${cartTotal} PLN matches sum of listing prices ${expectedTotal} PLN`);
});