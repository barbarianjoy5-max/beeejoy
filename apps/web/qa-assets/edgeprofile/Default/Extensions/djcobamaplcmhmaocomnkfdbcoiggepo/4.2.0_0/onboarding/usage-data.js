/**
 * 使用統計データ説明ページ（onboarding/usage-data.html）用のUIスクリプト
 *
 * - MV3のCSPに合わせて、インラインスクリプトは使わない
 * - preferredUiLocale を優先して data-i18n / data-i18n-attr を置換
 * - 「閉じる」: ウィンドウを閉じる
 */

(() => {
  const closeButton = document.getElementById("close");
  const onboardingI18n = window.__GRABIT_ONBOARDING_I18N__;

  const closeWindow = () => {
    try {
      window.close();
    } catch (_) {
      // ignore
    }
  };

  void onboardingI18n?.initializePage?.();

  closeButton?.addEventListener("click", () => {
    closeWindow();
  });
})();
