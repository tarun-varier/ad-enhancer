import assert from "node:assert/strict";
import test from "node:test";
import * as cheerio from "cheerio";

import {
  buildStableSelector,
  findBestCtaElement,
  getElementActionText,
} from "../lib/ctaTargeting.ts";

test("findBestCtaElement prefers hero CTA over nav/logo links", () => {
  const html = `
    <html>
      <body>
        <header class="globalNavigation_logoContainer__BR_e9">
          <a class="globalNavigation_logo__i44_w" href="/product">TRY NOTION FOR FREE</a>
          <nav><a href="/pricing">Pricing</a></nav>
        </header>
        <main>
          <section class="hero">
            <a class="button primary" href="/signup">Get Notion free</a>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const best = findBestCtaElement($, {
    expectedText: "Get Notion free",
  });

  assert.ok(best, "Expected a CTA element to be selected");
  assert.equal(getElementActionText($, best), "Get Notion free");
});

test("findBestCtaElement avoids footer links and picks action button", () => {
  const html = `
    <html>
      <body>
        <footer><a href="/terms">Terms</a></footer>
        <main>
          <section>
            <button class="cta">Start free trial</button>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const best = findBestCtaElement($, {
    expectedText: "Start free trial",
  });

  assert.ok(best, "Expected a CTA element to be selected");
  assert.equal(getElementActionText($, best), "Start free trial");
});

test("findBestCtaElement picks CTA even when selector is generic", () => {
  const html = `
    <html>
      <body>
        <header>
          <a href="/product">TRY NOTION FOR FREE</a>
        </header>
        <main>
          <section class="hero">
            <a href="/signup" class="primary-cta">Get started now</a>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const best = findBestCtaElement($, {
    selector: "a, button",
    expectedText: "Get started now",
  });

  assert.ok(best, "Expected a CTA element to be selected");
  assert.equal(getElementActionText($, best), "Get started now");
});

test("findBestCtaElement does not rewrite global nav CTA copy", () => {
  const html = `
    <html>
      <body>
        <header class="globalNavigation_logoContainer__BR_e9">
          <a class="globalNavigation_logo__i44_w" aria-label="Notion – Home" href="/product">TRY NOTION FOR FREE</a>
        </header>
        <main>
          <section class="hero">
            <button class="button primary">Start free trial</button>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const best = findBestCtaElement($, {
    selector: "a, button",
    expectedText: "Try basecamp for free",
  });

  assert.ok(best, "Expected a CTA element to be selected");
  assert.equal(getElementActionText($, best), "Start free trial");
});

test("findBestCtaElement still avoids nav when expected text matches nav", () => {
  const html = `
    <html>
      <body>
        <header class="globalNavigation_logoContainer__BR_e9">
          <a class="globalNavigation_logo__i44_w" aria-label="Notion – Home" href="/product">TRY NOTION FOR FREE</a>
        </header>
        <main>
          <section class="hero">
            <a class="hero-cta" href="/signup">Get started</a>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const best = findBestCtaElement($, {
    selector: "a, button",
    expectedText: "TRY NOTION FOR FREE",
  });

  assert.ok(best, "Expected a CTA element to be selected");
  assert.equal(getElementActionText($, best), "Get started");
});

test("buildStableSelector returns specific unique selector", () => {
  const html = `
    <html>
      <body>
        <header>
          <a href="/product">TRY NOTION FOR FREE</a>
        </header>
        <main>
          <section class="hero">
            <a href="/signup" class="hero-cta primary-cta">Get started</a>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const best = findBestCtaElement($, { selector: "a, button" });

  assert.ok(best, "Expected a CTA element to be selected");

  const selector = buildStableSelector($, best);
  assert.notEqual(selector, "a, button");
  assert.equal($(selector).length, 1);
  assert.equal(getElementActionText($, $(selector)), "Get started");
});

test("findBestCtaElement prefers short hero CTA over long accordion controls", () => {
  const html = `
    <html>
      <body>
        <header class="globalNavigation_container__x43sE">
          <a class="globalNavigation_logo__i44_w" href="/product">TRY NOTION FOR FREE</a>
        </header>
        <main>
          <section class="HomepageHeroAgents_hero__1Abc">
            <a href="/signup" class="HeroCTA_cta__hOE_c button_buttonVariantPrimary__mUFQZ">Get Notion free</a>
            <a href="/contact-sales" class="HeroCTA_cta__hOE_c button_secondary__0_CV3">Request a demo</a>
          </section>

          <section class="bentoCarouselHeader">
            <button class="bentoCarouselHeader_accordionTrigger__JkTAA">
              Create your ownMake a Custom Agent for any work that repeats.
            </button>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const best = findBestCtaElement($, {
    selector:
      "main .hero a, main .hero button, .hero a, .hero button, a.cta, button.cta, main a, main button, a, button",
  });

  assert.ok(best, "Expected a CTA element to be selected");
  assert.equal(getElementActionText($, best), "Get Notion free");
});
