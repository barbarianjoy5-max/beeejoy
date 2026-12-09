'use strict';

const config = {
  delay: null,
  mode: {
    get method() {
      return 'parallel';
    }
  },
  supports: false
};

function restore() {
  if (config.mode.support === false) {
    document.getElementById('batch').closest('tr').style = 'opacity: 0.5; pointer-events: none;';
  }

  if (config.remote) {
    document.getElementById('remote').closest('tr').classList.remove('hidden');
  }

  const command = {
    executable: {
      Mac: 'open',
      Win: '%ProgramFiles%\\Softdeluxe\\Free Download Manager\\fdm.exe',
      Lin: 'fdm'
    },
    args: {
      Mac: '-a "Free Download Manager" "[URL]"',
      Win: '"[URL]"',
      Lin: '"[URL]"'
    },
    get guess() {
      const os = navigator.platform.substr(0, 3);
      const executable = command.executable;
      const args = command.args[os];
      return {
        executable: executable[os],
        args
      };
    }
  };

  chrome.storage.local.get(Object.assign(command.guess, {
    'context.open-link': true,
    'context.open-video': true,
    'context.grab': true,
    'context.extract': true,
    'mimes': [],
    'whitelist': [],
    'delay': 1000,
    'mode': config.mode.method === 'batch',
    'remote': config.remote
  }), prefs => {
    document.getElementById('mimes').value = prefs.mimes.join(', ');
    document.getElementById('whitelist').value = prefs.whitelist.join(', ');
    document.getElementById('delay').value = prefs.delay;
    document.getElementById('batch').checked = prefs.mode;
    document.getElementById('remote').value = prefs.remote;

    document.getElementById('executable').value = prefs.executable;
    document.getElementById('args').value = prefs.args;
    document.getElementById('context.open-link').checked = prefs['context.open-link'];
    document.getElementById('context.open-video').checked = prefs['context.open-video'];
    document.getElementById('context.grab').checked = prefs['context.grab'];
    document.getElementById('context.extract').checked = prefs['context.extract'];
  });
}

function save() {
  const executable = document.getElementById('executable').value;
  const args = document.getElementById('args').value;
  const mimes = document.getElementById('mimes').value
    .split(/\s*,\s*/).filter((s, i, l) => s && l.indexOf(s) === i && s.indexOf('/') !== -1);

  const whitelist = document.getElementById('whitelist').value
    .split(/\s*,\s*/).filter((s, i, l) => s && l.indexOf(s) === i);

  chrome.storage.local.set({
    mimes,
    whitelist,
    executable,
    args,
    'remote': document.getElementById('remote').value,
    'mode': document.getElementById('batch').checked ? 'batch' : 'parallel',
    'delay': Math.max(50, document.getElementById('delay').value),
    'context.open-link': document.getElementById('context.open-link').checked,
    'context.open-video': document.getElementById('context.open-video').checked,
    'context.grab': document.getElementById('context.grab').checked,
    'context.extract': document.getElementById('context.extract').checked
  }, () => {
    const status = document.getElementById('status');
    status.textContent = 'Options saved.';
    setTimeout(() => status.textContent = '', 750);
    restore();
  });
}

document.addEventListener('DOMContentLoaded', restore);
document.getElementById('save').addEventListener('click', save);

document.getElementById('reset').addEventListener('click', e => {
  if (e.detail === 1) {
    const status = document.getElementById('status');
    window.setTimeout(() => status.textContent = '', 750);
    status.textContent = 'Double-click to reset!';
  }
  else {
    localStorage.clear();
    chrome.storage.local.clear(() => {
      chrome.runtime.reload();
      window.close();
    });
  }
});
// support
document.getElementById('support').addEventListener('click', () => chrome.tabs.create({
  url: chrome.runtime.getManifest().homepage_url + '&rd=donate'
}));
// test
document.getElementById('test').addEventListener('click', () => chrome.tabs.create({
  url: 'https://webbrowsertools.com/test-download-with/'
}));
