import assert from "node:assert/strict";
import test from "node:test";
import * as cheerio from "cheerio";

import {
  buildStableSelector,
  findCtaTargetsForUpdate,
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

test("findCtaTargetsForUpdate returns hero and navbar CTAs when both exist", () => {
  const html = `
    <html>
      <body>
        <header>
          <nav>
            <a class="nav__button nav__button--signup" href="/pricing#packages">Sign up free</a>
          </nav>
        </header>
        <main>
          <section class="hero">
            <a class="hero-cta" href="/pricing#packages">Try Basecamp for free</a>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const targets = findCtaTargetsForUpdate($, {
    selector: "a,button",
    expectedText: "Try Basecamp for free",
  });

  const texts = targets.map((el) => getElementActionText($, el));
  assert.deepEqual(texts, ["Try Basecamp for free", "Sign up free"]);
});

test("findCtaTargetsForUpdate falls back to navbar CTA when hero is not a CTA", () => {
  const html = `
    <html>
      <body>
        <header>
          <nav>
            <a class="nav__button" href="/signup">Get started</a>
          </nav>
        </header>
        <main>
          <section>
            <button class="accordion-trigger">Learn more about all product capabilities and roadmap</button>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const targets = findCtaTargetsForUpdate($, {
    selector: "a,button",
    expectedText: "Get started",
  });

  const texts = targets.map((el) => getElementActionText($, el));
  assert.deepEqual(texts, ["Get started"]);
});

test("findCtaTargetsForUpdate checks sidebar CTA candidates", () => {
  const html = `
    <html>
      <body>
        <aside class="sidebar">
          <a class="sidebar-cta" href="/signup">Start free trial</a>
        </aside>
        <main>
          <section>
            <p>Product details</p>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const targets = findCtaTargetsForUpdate($, {
    selector: "a,button",
    expectedText: "Start free trial",
  });

  const texts = targets.map((el) => getElementActionText($, el));
  assert.deepEqual(texts, ["Start free trial"]);
});

test("findCtaTargetsForUpdate ignores non-hero main CTA-like controls when hero exists", () => {
  const html = `
    <html>
      <body>
        <header>
          <nav>
            <a class="nav__button" href="/signup">Sign up free</a>
          </nav>
        </header>
        <main>
          <section class="hero">
            <a class="hero-cta" href="/signup">Try Basecamp for free</a>
          </section>
          <section class="newsletter">
            <button id="subscribe">Subscribe</button>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const targets = findCtaTargetsForUpdate($, {
    selector: "a,button",
    expectedText: "Sign up free",
  });

  const texts = targets.map((el) => getElementActionText($, el));
  assert.deepEqual(texts, ["Try Basecamp for free", "Sign up free"]);
});

test("findCtaTargetsForUpdate does not treat footer subscribe form as main CTA", () => {
  const html = `
    <html>
      <body>
        <header>
          <nav>
            <a id="sign-up-nav" class="nav__button nav__button--signup" href="/pricing#packages">Sign up free</a>
          </nav>
        </header>
        <main>
          <section>
            <p>Content</p>
          </section>
        </main>
        <footer>
          <form id="mc-embedded-subscribe-form">
            <button id="mc-embedded-subscribe">Subscribe</button>
          </form>
        </footer>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const targets = findCtaTargetsForUpdate($, {
    selector: "a,button",
    expectedText: "Sign up free",
  });

  const texts = targets.map((el) => getElementActionText($, el));
  assert.deepEqual(texts, ["Sign up free"]);
});

test("findCtaTargetsForUpdate prefers sign-in CTA when auth-oriented", () => {
  const html = `
    <html>
      <body>
        <header>
          <nav class="nav">
            <div class="nav__buttons">
              <a class="nav__button nav__button--launchpad" href="https://launchpad.37signals.com/signin">Sign in</a>
              <a class="nav__button nav__button--signup" href="/pricing#packages">Sign up free</a>
            </div>
          </nav>
        </header>
        <main>
          <section class="hero">
            <a class="hero-cta" href="/pricing#packages">Try Basecamp for free</a>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const targets = findCtaTargetsForUpdate($, {
    selector: "a,button",
    expectedText: "Sign in",
    authOriented: true,
  });

  const texts = targets.map((el) => getElementActionText($, el));
  assert.deepEqual(texts, ["Sign in"]);
});

test("findCtaTargetsForUpdate returns hero and nav for auth-oriented pages when both are auth CTAs", () => {
  const html = `
    <html>
      <body>
        <header>
          <nav>
            <a class="nav-signin" href="/signin">Sign in</a>
          </nav>
        </header>
        <main>
          <section class="hero">
            <a class="hero-signin" href="/signin">Sign in to dashboard</a>
          </section>
        </main>
      </body>
    </html>
  `;

  const $ = cheerio.load(html);
  const targets = findCtaTargetsForUpdate($, {
    selector: "a,button",
    expectedText: "Sign in",
    authOriented: true,
  });

  const texts = targets.map((el) => getElementActionText($, el));
  assert.deepEqual(texts, ["Sign in to dashboard", "Sign in"]);
});
