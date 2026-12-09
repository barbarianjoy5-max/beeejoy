/**
 * オンボーディングページ向けの表示言語ユーティリティ
 *
 * - storage.local の preferredUiLocale を優先し、system のときだけブラウザ言語を使う
 * - 生成済み locale catalog から文言を引き、chrome.i18n 固定依存を避ける
 * - setup / usage-data で同じロケール解決と DOM 反映を共有する
 */

(() => {
  const DEFAULT_BROWSER_SITE_LOCALE = "en";
  const DEFAULT_PREFERRED_UI_LOCALE = "system";
  const PREFERRED_UI_LOCALE_STORAGE_KEY = "preferredUiLocale";
  const catalogs = window.__GRABIT_UI_LOCALE_MESSAGES__ || {};

  const normalizeLocaleToken = (value) => value.trim().replace(/\s+/gu, "").replace(/_/gu, "-").toLowerCase();

  const inferChineseLocale = (normalized) => {
    if (
      normalized === "zh"
      || normalized === "zh-cn"
      || normalized === "zh-sg"
      || normalized.startsWith("zh-hans")
    ) {
      return "zh-CN";
    }
    if (
      normalized === "zh-tw"
      || normalized === "zh-hk"
      || normalized === "zh-mo"
      || normalized.startsWith("zh-hant")
    ) {
      return "zh-TW";
    }
    return "zh-CN";
  };

  const detectSupportedSiteLocale = (input) => {
    if (!input || typeof input !== "string") return null;
    const normalized = normalizeLocaleToken(input);
    if (!normalized) return null;
    if (normalized === "ja") return "ja";
    if (normalized === "en") return "en";
    if (normalized === "de") return "de";
    if (normalized === "pl") return "pl";
    if (normalized === "zh-tw") return "zh-TW";
    if (normalized === "zh-cn") return "zh-CN";
    if (normalized.startsWith("zh")) return inferChineseLocale(normalized);

    const delimiterIndex = normalized.search(/-/u);
    const base = delimiterIndex >= 0 ? normalized.slice(0, delimiterIndex) : normalized;
    if (base === "ja") return "ja";
    if (base === "en") return "en";
    if (base === "de") return "de";
    if (base === "pl") return "pl";
    if (base === "zh") return inferChineseLocale(normalized);
    return null;
  };

  const normalizePreferredUiLocale = (value, fallback = DEFAULT_PREFERRED_UI_LOCALE) => {
    if (typeof value === "string" && value.trim().toLowerCase() === DEFAULT_PREFERRED_UI_LOCALE) {
      return DEFAULT_PREFERRED_UI_LOCALE;
    }
    const detected = detectSupportedSiteLocale(value);
    return detected || fallback;
  };

  const toChromeLocaleDir = (locale) => {
    if (locale === "zh-CN") return "zh_CN";
    if (locale === "zh-TW") return "zh_TW";
    return locale;
  };

  const buildRuntimeLocaleCandidates = () => {
    const candidates = [];
    const uiLanguage = typeof chrome !== "undefined"
      ? chrome?.i18n?.getUILanguage?.()
      : undefined;
    if (typeof uiLanguage === "string" && uiLanguage.trim()) {
      candidates.push(uiLanguage);
    }

    if (navigator?.languages && typeof navigator.languages.length === "number") {
      for (let index = 0; index < navigator.languages.length; index += 1) {
        candidates.push(navigator.languages[index]);
      }
    }

    if (typeof navigator?.language === "string" && navigator.language.trim()) {
      candidates.push(navigator.language);
    }
    return candidates;
  };

  const resolvePreferredSiteLocale = (
    candidates,
    fallback = DEFAULT_BROWSER_SITE_LOCALE
  ) => {
    for (const candidate of candidates) {
      const normalized = detectSupportedSiteLocale(candidate);
      if (normalized) {
        return normalized;
      }
    }
    return fallback;
  };

  const resolveEffectiveLocale = (
    preferredUiLocale = DEFAULT_PREFERRED_UI_LOCALE,
    runtimeCandidates = buildRuntimeLocaleCandidates()
  ) => {
    const normalizedPreferredUiLocale = normalizePreferredUiLocale(preferredUiLocale);
    if (normalizedPreferredUiLocale !== DEFAULT_PREFERRED_UI_LOCALE) {
      return normalizedPreferredUiLocale;
    }
    return resolvePreferredSiteLocale(runtimeCandidates, DEFAULT_BROWSER_SITE_LOCALE);
  };

  const readPreferredUiLocale = () => new Promise((resolve) => {
    if (
      typeof chrome === "undefined"
      || !chrome?.storage?.local
      || typeof chrome.storage.local.get !== "function"
    ) {
      resolve(DEFAULT_PREFERRED_UI_LOCALE);
      return;
    }

    chrome.storage.local.get([PREFERRED_UI_LOCALE_STORAGE_KEY], (items) => {
      resolve(normalizePreferredUiLocale(items?.[PREFERRED_UI_LOCALE_STORAGE_KEY]));
    });
  });

  const getMessage = (key, locale) => {
    const localeDir = toChromeLocaleDir(locale);
    const byLocale = catalogs?.[localeDir];
    const text = byLocale?.[key] || catalogs?.en?.[key] || "";
    return String(text || "");
  };

  const applyDocumentI18n = (locale) => {
    document.documentElement.lang = locale;

    const titleKey = document.documentElement.getAttribute("data-i18n-title");
    if (titleKey) {
      const title = getMessage(titleKey, locale);
      if (title) {
        document.title = title;
      }
    }

    document.querySelectorAll("[data-i18n]").forEach((node) => {
      const key = node.getAttribute("data-i18n");
      if (!key) return;
      const text = getMessage(key, locale);
      if (!text) return;
      node.textContent = text;
    });

    document.querySelectorAll("[data-i18n-attr]").forEach((node) => {
      const raw = node.getAttribute("data-i18n-attr");
      if (!raw) return;
      raw.split(",").forEach((pair) => {
        const trimmed = pair.trim();
        if (!trimmed) return;
        const [attr, key] = trimmed.split(":").map((value) => value.trim());
        if (!attr || !key) return;
        const text = getMessage(key, locale);
        if (!text) return;
        node.setAttribute(attr, text);
      });
    });
  };

  const initializePage = async () => {
    const preferredUiLocale = await readPreferredUiLocale();
    const locale = resolveEffectiveLocale(preferredUiLocale);
    applyDocumentI18n(locale);
    return {
      locale,
      preferredUiLocale,
      getMessage: (key) => getMessage(key, locale),
    };
  };

  window.__GRABIT_ONBOARDING_I18N__ = Object.freeze({
    initializePage,
    resolveEffectiveLocale,
    normalizePreferredUiLocale,
  });
})();
