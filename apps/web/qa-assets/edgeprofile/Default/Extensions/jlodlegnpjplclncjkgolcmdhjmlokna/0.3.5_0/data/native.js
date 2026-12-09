/* global args, env, push, done */

const command = args[0].replace(/%([^%]+)%/g, (_, n) => {
  if (n === 'ProgramFiles(x86)' && !env[n]) {
    return env['ProgramFiles'];
  }
  return env[n];
});

const {spawn} = require('child_process');
const fdm = spawn(command, args.map(s => s.replace(/\[COOKIES\]/g, '.')).slice(1), {
  detached: true,
  windowsVerbatimArguments: false
});
let stdout = '';
fdm.stdout.on('data', data => stdout += data);
let stderr = '';
fdm.stderr.on('data', data => stderr += data);

stdout += command;
fdm.on('close', code => {
  push({code, stdout, stderr});
  done();
});
