/**
 * オンボーディング案内ページ（onboarding/setup.html）用のUIスクリプト
 *
 * - MV3のCSPに合わせて、インラインスクリプトは使わない
 * - preferredUiLocale を優先して data-i18n / data-i18n-attr を置換
 * - 「送信に同意して使い始める」: analyticsConsent.enabled を true で保存し、案内URLを開く
 * - 「送信せずに使い始める」: 同意を false で保存し、案内URLを開く
 */

(() => {
  const agreeButton = document.getElementById("agree");
  const laterButton = document.getElementById("later");
  const errorMessage = document.getElementById("consent-error");
  let saving = false;
  const siteConfig = window.__GRABIT_SITE_CONFIG__;
  const onboardingI18n = window.__GRABIT_ONBOARDING_I18N__;
  const initializePagePromise = onboardingI18n?.initializePage?.();

  const closeWindow = () => {
    try {
      window.close();
    } catch (_) {
      // ignore
    }
  };

  const resolvePageLocale = async () => {
    const initialized = await initializePagePromise;
    return initialized?.locale || onboardingI18n?.resolveEffectiveLocale?.() || "en";
  };

  const openDownloadTestPage = async () => {
    if (!siteConfig?.baseUrl || !siteConfig?.localePathSegments) {
      return;
    }

    const locale = await resolvePageLocale();
    const localePath = siteConfig.localePathSegments[locale]
      || siteConfig.localePathSegments[siteConfig.defaultLocale]
      || siteConfig.localePathSegments.en;
    if (!localePath) {
      return;
    }
    const url = `${siteConfig.baseUrl.replace(/\/+$/g, "")}/${localePath}/download-test/`;
    chrome.tabs.create({ url }, () => {
      closeWindow();
    });
  };

  const setConsentEnabled = async (enabled) => {
    if (saving) return;
    saving = true;
    agreeButton.disabled = true;
    laterButton.disabled = true;
    errorMessage.hidden = true;
    try {
      await new Promise((resolve, reject) => {
        // Optionsと同じ撤回識別子を同意OFFと同時に保存する。
        const values = { analyticsConsent: { enabled } };
        if (!enabled) values.analyticsConsentQueueGeneration = crypto.randomUUID();
        chrome.storage.sync.set(values, () => {
          if (chrome.runtime.lastError) reject(new Error("save_failed"));
          else resolve();
        });
      });
      await openDownloadTestPage();
    } catch (_) {
      const initialized = await initializePagePromise;
      errorMessage.textContent = initialized.getMessage("onboarding_setup_save_error");
      errorMessage.hidden = false;
    } finally {
      saving = false;
      agreeButton.disabled = false;
      laterButton.disabled = false;
    }
  };

  agreeButton?.addEventListener("click", () => {
    setConsentEnabled(true);
  });

  laterButton?.addEventListener("click", () => {
    setConsentEnabled(false);
  });
})();
