/* global Parser */

if (typeof importScripts !== 'undefined') {
  self.importScripts('utils/termlib_parser.js');
  self.importScripts('context.js');
}

const config = {};
config.mode = {
  get method() {
    return 'parallel';
  },
  supports: false
};
config.command = {
  executable: {
    Mac: 'open',
    Win: '%ProgramFiles%\\Softdeluxe\\Free Download Manager\\fdm.exe',
    Lin: 'fdm'
  },
  args: {
    Mac: `-a "Free Download Manager" "[URL]"`,
    Win: `"[URL]"`,
    Lin: `"[URL]"`
  },
  get guess() {
    const os = navigator.platform.substr(0, 3);
    const executable = config.command.executable;
    const args = config.command.args[os];
    return {
      executable: executable[os],
      args
    };
  }
};

const notify = async e => {
  const message = e.message || e || '';

  const id = await chrome.notifications.create({
    title: chrome.runtime.getManifest().name,
    type: 'basic',
    iconUrl: '/data/icons/48.png',
    message: message.startsWith('bg_') ? chrome.i18n.getMessage(message) : message
  });
  setTimeout(chrome.notifications.clear, 3000, id);
};

const execute = async d => {
  const prefs = await chrome.storage.local.get(config.command.guess);

  if (!prefs.executable) {
    return notify('bg_empty');
  }

  const p = new Parser();
  // do not escape expressions
  p.escapeExpressions = {};

  // remove args that are not provided
  if (!d.referrer) {
    prefs.args = prefs.args
      .replace(/\s[^\s]*\[REFERRER\][^\s]*\s/, ' ');
  }
  if (!d.filename) {
    prefs.args = prefs.args
      .replace(/\s[^\s]*\[FILENAME\][^\s]*\s/, ' ')
      .replace(/\s[^\s]*\[DISK][^\s]*\s/, ' ');
  }

  let url = d.finalUrl || d.url;
  if (Array.isArray(url)) {
    url = url.join(config.mode.sep);
  }
  // we do not support cookies for FDM
  prefs.args = prefs.args.replace('--load-cookies=[COOKIES]', '');

  // remove path from filename
  const name = (d.filename || '').split(/[/\\]/).pop();
  const termref = {
    lineBuffer: prefs.args
      .replace(/\[URL\]/g, url)
      .replace(/\[REFERRER\]/g, d.referrer)
      .replace(/\[FILENAME\]/g, name)
      .replace(/\[DISK\]/g, (d.filename || ''))
      .replace(/\[USERAGENT\]/g, navigator.userAgent)
      .replace(/\\/g, '\\\\')
  };
  p.parseLine(termref);

  const script = await fetch('/data/native.js').then(r => r.text());
  const res = await Promise.race([
    chrome.runtime.sendNativeMessage('com.add0n.native_client', {
      permissions: ['path', 'child_process'],
      args: [prefs.executable, ...termref.argv],
      script
    }).catch(e => {}),
    new Promise(resolve => setTimeout(() => { // resolve with delay
      resolve({
        code: 0
      });
    }, config.delay || 5000))
  ]);

  if (!res) {
    chrome.tabs.create({
      url: '/data/guide-fdm/index.html'
    });
    throw Error('Empty Response');
  }

  if (res.code !== 0) {
    const msg = res.stderr || res.error || res.err;
    console.warn(msg);
    if (msg?.includes('ENOENT')) {
      throw Error(chrome.i18n.getMessage('bg_not_found'));
    }
    throw Error(msg);
  }
};

const transfer = async d => {
  try {
    await execute(d);
    if (d.id) {
      chrome.downloads.erase({
        id: d.id
      });
    }
  }
  catch (e) {
    console.error(e);
    notify(e);
  }
};

let id;
function observe(d, response = () => {}) {
  if (d.url.includes('github.com/belaviyo/native-client')) {
    return false;
  }
  if (id === d.id || d.error) {
    return false;
  }

  chrome.storage.local.get({
    resumed: false,
    mimes: [],
    whitelist: []
  }, prefs => {
    if (prefs.resumed === false) {
      if (d.referrer === '' || d.bytesReceived > 0) {
        console.info('[skipped]', 'Download is resumed from broken', d);
        return false;
      }
    }
    if (prefs.mimes.includes(d.mime)) {
      return false;
    }
    response();

    const url = d.finalUrl || d.url;

    if (url.startsWith('http') || url.startsWith('ftp')) {
      if (prefs.whitelist.length) {
        let matched = false;
        const hostnames = [d.url, d.finalUrl, d.referrer].map(href => {
          try {
            return (new URL(href)).hostname;
          }
          catch (e) {}
        }).filter(a => a);


        for (const hostname of hostnames) {
          if (prefs.whitelist.some(s => s.endsWith(hostname) || hostname.endsWith(s))) {
            matched = true;
            break;
          }
        }

        if (matched === false) {
          return false;
        }
      }
      chrome.downloads.pause(d.id, () => chrome.tabs.query({
        active: true,
        currentWindow: true
      }, tabs => {
        transfer(d, tabs && tabs.length ? tabs[0] : {});
      }));
    }
  });
}

const power = enabled => {
  if (enabled) {
    chrome.downloads.onCreated.addListener(observe);
  }
  else {
    chrome.downloads.onCreated.removeListener(observe);
  }
  chrome.action.setIcon({
    path: {
      '16': '/data/icons/' + (enabled ? '' : 'disabled/') + '16.png',
      '32': '/data/icons/' + (enabled ? '' : 'disabled/') + '32.png'
    }
  });
  chrome.action.setTitle({
    title: chrome.runtime.getManifest().name + ' ' + (enabled ? '(downloads are sent to FDM)' : '(inactive)')
  });
};

const onCommand = (toggle = true) => chrome.storage.local.get({
  enabled: false
}).then(prefs => {
  const enabled = toggle ? !prefs.enabled : prefs.enabled;
  chrome.storage.local.set({
    enabled
  });
  power(enabled);
});
chrome.action.onClicked.addListener(onCommand);
{
  const once = () => {
    if (once.done) {
      return;
    }
    once.done = true;

    onCommand(false);
  };
  chrome.runtime.onStartup.addListener(once);
  chrome.runtime.onInstalled.addListener(once);
}

//
chrome.runtime.onMessage.addListener((request, sender, response) => {
  const {method} = request;
  if (method === 'notify') {
    const {message} = request;
    notify(message);
  }
  else if (method === 'download') {
    transfer(Object.assign({
      referrer: sender.tab.url
    }, request.job), sender.tab);
  }
  else if (request.method === 'close-me') {
    chrome.tabs.sendMessage(sender.tab.id, {
      cmd: 'close-me'
    });
  }
  else if (method === 'link-collector') {
    chrome.scripting.executeScript({
      target: {
        tabId: sender.tab.id,
        allFrames: true
      },
      func: () => [
        [...document.images].map(i => i.src),
        [...document.querySelectorAll('video, source')].map(v => v.src),
        [...document.querySelectorAll('a')].map(a => a.href)
      ].flat().filter(s => s && (s.startsWith('http') || s.startsWith('ftp') || s.startsWith('data:')))
    }).then(r => response(r.map(o => o.result).flat())).catch(notify);

    return true;
  }
});

/* FAQs & Feedback */
{
  const {management, runtime: {onInstalled, setUninstallURL, getManifest}, storage, tabs} = chrome;
  if (navigator.webdriver !== true) {
    const {homepage_url: page, name, version} = getManifest();
    onInstalled.addListener(({reason, previousVersion}) => {
      management.getSelf(({installType}) => installType === 'normal' && storage.local.get({
        'faqs': true,
        'last-update': 0
      }, prefs => {
        if (reason === 'install' || (prefs.faqs && reason === 'update')) {
          const doUpdate = (Date.now() - prefs['last-update']) / 1000 / 60 / 60 / 24 > 45;
          if (doUpdate && previousVersion !== version) {
            tabs.query({active: true, lastFocusedWindow: true}, tbs => tabs.create({
              url: page + '&version=' + version + (previousVersion ? '&p=' + previousVersion : '') + '&type=' + reason,
              active: reason === 'install',
              ...(tbs && tbs.length && {index: tbs[0].index + 1})
            }));
            storage.local.set({'last-update': Date.now()});
          }
        }
      }));
    });
    setUninstallURL(page + '&rd=feedback&name=' + encodeURIComponent(name) + '&version=' + version);
  }
}
