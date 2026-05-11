/**
 * FILE: pages/HomePage.ts
 * Page Object for the Home Page.
 * JAVA EQUIVALENT: pages/HomePage.java
 *
 * Self-healing is automatic — this class calls this.actionUtils.*
 * which resolves to HealingInterceptor (injected via BasePage).
 * No healing code here — zero boilerplate.
 */

import { type Page } from '@playwright/test';
import { BasePage }          from '../base/BasePage';
import { HomePageLocators }  from '../locators/HomePageLocators';
import { retryAction }       from '../utils/RetryUtils';

interface ProductCardInfo {
  title: string;
  price: string;
  index: number;
}

export class HomePage extends BasePage {

  // Locator properties — lazy, re-queried on every interaction
  private readonly logo;
  private readonly searchBox;
  private readonly searchButton;
  private readonly cartIcon;
  private readonly cartItemCount;
  private readonly heroBanner;
  private readonly heroCTAButton;
  private readonly featuredProductsSection;
  private readonly productCards;
  private readonly cookieBanner;
  private readonly acceptCookiesButton;
  private readonly emailPopup;
  private readonly closePopupButton;

  constructor(page: Page) {
    super(page);
    this.logo                    = this.locate(HomePageLocators.logo);
    this.searchBox               = this.locate(HomePageLocators.searchBox);
    this.searchButton            = this.locate(HomePageLocators.searchButton);
    this.cartIcon                = this.locate(HomePageLocators.cartIcon);
    this.cartItemCount           = this.locate(HomePageLocators.cartItemCount);
    this.heroBanner              = this.locate(HomePageLocators.heroBanner);
    this.heroCTAButton           = this.locate(HomePageLocators.heroCTAButton);
    this.featuredProductsSection = this.locate(HomePageLocators.featuredProductsSection);
    this.productCards            = this.locate(HomePageLocators.productCards);
    this.cookieBanner            = this.locate(HomePageLocators.cookieBanner);
    this.acceptCookiesButton     = this.locate(HomePageLocators.acceptCookiesButton);
    this.emailPopup              = this.locate(HomePageLocators.emailPopup);
    this.closePopupButton        = this.locate(HomePageLocators.closePopupButton);
  }

  // ── Navigation ───────────────────────────────────────────────────────

  async open(): Promise<void> {
    this.logger.info('Opening Home Page...');
    await this.navigate('/');
    await this.handlePopupsIfPresent();
    this.logger.info('✓ Home Page opened.');
  }

  async handlePopupsIfPresent(): Promise<void> {
    const TIMEOUT = 3000;
    try {
      await this.waitUtils.waitForVisible(this.cookieBanner, TIMEOUT);
      await this.actionUtils.click(this.acceptCookiesButton, 'Accept Cookies');
      await this.waitUtils.waitForHidden(this.cookieBanner, TIMEOUT);
    } catch { this.logger.debug('No cookie banner.'); }

    try {
      await this.waitUtils.waitForVisible(this.emailPopup, TIMEOUT);
      await this.actionUtils.click(this.closePopupButton, 'Close Popup');
      await this.waitUtils.waitForHidden(this.emailPopup, TIMEOUT);
    } catch { this.logger.debug('No email popup.'); }
  }

  // ── Search ───────────────────────────────────────────────────────────

  async search(keyword: string): Promise<void> {
    this.logger.info(`Searching for: "${keyword}"`);
    await this.actionUtils.fill(this.searchBox, keyword, 'Search Box');
    await this.actionUtils.pressKey(this.searchBox, 'Enter');
    await this.waitUtils.waitForPageLoad('domcontentloaded');
    this.logger.info(`✓ Search submitted: "${keyword}"`);
  }

  async searchWithRetry(keyword: string): Promise<void> {
    await retryAction(async () => this.search(keyword), `search "${keyword}"`, 3, 1000);
  }

  // ── Header ───────────────────────────────────────────────────────────

  async clickLogo(): Promise<void> {
    await this.actionUtils.click(this.logo, 'Site Logo');
    await this.waitUtils.waitForPageLoad();
  }

  async openCart(): Promise<void> {
    await this.actionUtils.click(this.cartIcon, 'Cart Icon');
  }

  async getCartItemCount(): Promise<number> {
    const visible = await this.actionUtils.isVisible(this.cartItemCount);
    if (!visible) return 0;
    const text  = await this.actionUtils.getText(this.cartItemCount, 'Cart Count');
    const count = parseInt(text, 10);
    return isNaN(count) ? 0 : count;
  }

  // ── Hero ─────────────────────────────────────────────────────────────

  async isHeroBannerVisible(): Promise<boolean> {
    return this.actionUtils.isVisible(this.heroBanner);
  }

  async clickHeroCTA(): Promise<void> {
    await this.actionUtils.scrollIntoView(this.heroCTAButton, 'Hero CTA');
    await this.actionUtils.click(this.heroCTAButton, 'Hero CTA');
    await this.waitUtils.waitForPageLoad();
  }

  // ── Products ─────────────────────────────────────────────────────────

  async isFeaturedProductsSectionVisible(): Promise<boolean> {
    return this.actionUtils.isVisible(this.featuredProductsSection);
  }

  async getProductCardCount(): Promise<number> {
    return this.actionUtils.count(this.productCards);
  }

  async getAllProductCardInfo(): Promise<ProductCardInfo[]> {
    const count    = await this.productCards.count();
    const products: ProductCardInfo[] = [];
    for (let i = 0; i < count; i++) {
      const card    = this.productCards.nth(i);
      const titleEl = card.locator(HomePageLocators.productCardTitle);
      const priceEl = card.locator(HomePageLocators.productCardPrice);
      const title   = ((await titleEl.textContent()) ?? '').trim();
      const price   = ((await priceEl.textContent()) ?? '').trim();
      products.push({ title, price, index: i + 1 });
    }
    return products;
  }

  async clickProductByIndex(index: number): Promise<void> {
    const card = this.productCards.nth(index - 1);
    await this.actionUtils.scrollIntoView(card, `Product #${index}`);
    await this.actionUtils.click(card, `Product Card #${index}`);
    await this.waitUtils.waitForPageLoad();
  }

  // ── Footer ───────────────────────────────────────────────────────────

  async scrollToFooter(): Promise<void> {
    const footer = this.locate(HomePageLocators.footer);
    await this.actionUtils.scrollIntoView(footer, 'Footer');
  }

  async subscribeToNewsletter(email: string): Promise<void> {
    await this.scrollToFooter();
    const input  = this.locate(HomePageLocators.newsletterEmailInput);
    const submit = this.locate(HomePageLocators.newsletterSubmitButton);
    await this.actionUtils.fill(input, email, 'Newsletter Email');
    await this.actionUtils.click(submit, 'Newsletter Submit');
  }

  // ── Getters ──────────────────────────────────────────────────────────

  async getTitle(): Promise<string> { return this.getPageTitle(); }
  async getURL():   Promise<string> { return this.getCurrentURL(); }
}
