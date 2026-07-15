const { execSync } = require('child_process');
const path = require('path');

const sdkRoot =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  'C:\\Program Files (x86)\\Android\\android-sdk';
const adb = path.join(sdkRoot, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');

function run(command, options = {}) {
  try {
    return execSync(command, {
      encoding: 'utf8',
      stdio: options.silent ? 'pipe' : 'inherit',
      shell: true,
    });
  } catch (error) {
    if (options.ignoreFailure) {
      return options.silent ? error.stdout?.toString?.() ?? '' : undefined;
    }
    throw error;
  }
}

function quote(value) {
  return `"${value}"`;
}

function getPort5555ProcessId() {
  try {
    const output = execSync(
      'powershell -NoProfile -Command "(Get-NetTCPConnection -LocalPort 5555 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess"',
      { encoding: 'utf8', shell: true }
    ).trim();
    return output || null;
  } catch {
    return null;
  }
}

function getProcessName(pid) {
  try {
    return execSync(
      `powershell -NoProfile -Command "(Get-Process -Id ${pid} -ErrorAction SilentlyContinue).ProcessName"`,
      { encoding: 'utf8', shell: true }
    ).trim();
  } catch {
    return null;
  }
}

const portPid = getPort5555ProcessId();
if (portPid) {
  const processName = getProcessName(portPid);
  if (processName === 'SsRecEventMonitorService') {
    console.log('Detected Citrix Session Recording on port 5555 (conflicts with Android adb).');
    try {
      execSync(
        'powershell -NoProfile -Command "Stop-Service CitrixSmAudMonitor -Force -ErrorAction Stop"',
        { stdio: 'inherit', shell: true }
      );
      console.log('Stopped CitrixSmAudMonitor.');
    } catch {
      console.error(
        [
          '',
          'Cannot stop Citrix Session Recording without administrator rights.',
          'Before running Android development, open PowerShell as Administrator and run:',
          '  Stop-Service CitrixSmAudMonitor',
          '',
          'Or use Expo Go without auto-launching Android:',
          '  npm start',
          '',
        ].join('\n')
      );
      process.exit(1);
    }
  }
}

const adbCommand = quote(adb);
run(`${adbCommand} kill-server`, { ignoreFailure: true, silent: true });
run(`${adbCommand} start-server`, { ignoreFailure: true, silent: true });
run(`${adbCommand} disconnect emulator-5554`, { ignoreFailure: true, silent: true });

const devices = run(`${adbCommand} devices`, { ignoreFailure: true, silent: true }) ?? '';
if (/emulator-5554\s+offline/.test(devices)) {
  console.error(
    [
      '',
      'adb still sees a ghost emulator on port 5555.',
      'Another program is occupying the Android emulator port.',
      'Free port 5555, then run this command again.',
      '',
    ].join('\n')
  );
  process.exit(1);
}
