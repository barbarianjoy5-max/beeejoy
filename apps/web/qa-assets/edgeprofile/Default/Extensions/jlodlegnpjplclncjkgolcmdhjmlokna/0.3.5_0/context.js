/* global notify, transfer */

const LINK = /(?:(?:https?|ftp|file):\/\/|www\.|ftp\.)(?:\([-A-Z0-9+&@#/%=~_|$?!:,.]*\)|[-A-Z0-9+&@#/%=~_|$?!:,.])*(?:\([-A-Z0-9+&@#/%=~_|$?!:,.]*\)|[A-Z0-9+&@#/%=~_|$])/igm;

const links = {};
// remove cache when tab is closed
chrome.tabs.onRemoved.addListener(id => delete links[id]);

const grab = (mode, tabId) => chrome.scripting.executeScript({
  target: {tabId},
  func: mode => window.mode = mode,
  args: [mode]
}).then(() => chrome.scripting.executeScript({
  target: {tabId},
  files: ['/data/grab/inject.js']
})).catch(e => notify(e));

chrome.runtime.onMessage.addListener((request, sender, response) => {
  if (request.method === 'extracted-links') {
    response(links[sender.tab.id] || []);
  }
});

// contextMenus
const context = async () => {
  if (context.busy) {
    return;
  }
  context.busy = false;

  const add = o => {
    o.documentUrlPatterns = ['*://*/*'];
    chrome.contextMenus.create(o);
  };

  const prefs = await chrome.storage.local.get({
    'context.open-link': true,
    'context.open-video': true,
    'context.grab': true,
    'context.extract': true
  });

  await chrome.contextMenus.removeAll();

  add({
    id: 'test',
    title: chrome.i18n.getMessage('bg_sample_page'),
    contexts: ['action']
  });
  if (prefs['context.open-link']) {
    add({
      id: 'open-link',
      title: chrome.i18n.getMessage('bg_download_link'),
      contexts: ['link']
    });
  }
  if (prefs['context.open-video']) {
    add({
      id: 'open-video',
      title: chrome.i18n.getMessage('bg_download_media'),
      contexts: ['audio', 'video', 'image']
    });
  }
  if (prefs['context.grab']) {
    add({
      id: 'grab',
      title: chrome.i18n.getMessage('bg_download_links'),
      contexts: ['action', 'page']
    });
  }
  if (prefs['context.extract']) {
    add({
      id: 'extract',
      title: chrome.i18n.getMessage('bg_extract_links'),
      contexts: ['selection']
    });
  }
  if (navigator.userAgent.includes('Firefox')) {
    add({
      id: 'options',
      title: chrome.i18n.getMessage('bg_options'),
      contexts: ['action']
    });
  }

  context.busy = true;
};

chrome.runtime.onStartup.addListener(context);
chrome.runtime.onInstalled.addListener(context);
chrome.storage.onChanged.addListener(prefs => {
  if (Object.keys(prefs).some(s => s.startsWith('context.'))) {
    context();
  }
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === 'grab') {
    grab('none', tab.id);
  }
  else if (info.menuItemId === 'extract') {
    const es = info.selectionText.match(LINK) || [];

    const granted = await chrome.permissions.request({
      origins: ['*://*/*']
    });
    if (granted) {
      try {
        await chrome.scripting.executeScript({
          target: {
            tabId: tab.id,
            frameIds: [info.frameId]
          },
          func: es => window.extraLinks = es,
          args: [es]
        });
        const a = await chrome.scripting.executeScript({
          target: {
            tabId: tab.id,
            frameIds: [info.frameId]
          },
          files: ['/data/grab/selection.js']
        });
        if (a && a[0]) {
          const es = a[0].result.filter((s, i, l) => s && l.indexOf(s) === i);
          if (es.length) {
            links[tab.id] = es;
            grab('serve', tab.id);
          }
          else {
            notify('bg_no_link');
          }
        }
      }
      catch (e) {
        console.error(e);
        notify(e);
      }
    }
    else {
      notify('bg_permission_links');
    }
  }
  else if (info.menuItemId === 'test') {
    chrome.tabs.create({
      url: 'https://webbrowsertools.com/test-download-with/'
    });
  }
  else if (info.menuItemId === 'options') {
    chrome.runtime.openOptionsPage();
  }
  else {
    transfer({
      finalUrl: info.menuItemId === 'open-video' ? info.srcUrl : info.linkUrl,
      referrer: info.pageUrl
    }, tab);
  }
});
