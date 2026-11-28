const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Arch } = require('builder-util');

// npm installs optional native packages for the build host, not necessarily the
// target architecture. Materialize the locked target before builder collects it.
exports.default = async function prepareNativeUsb(context) {
  const arch = Arch[context.arch];
  const platform = context.electronPlatformName;
  const suffix =
    platform === 'win32'
      ? '-msvc'
      : platform === 'linux'
      ? arch === 'armv7l'
        ? '-gnueabihf'
        : '-gnu'
      : '';
  const arches =
    context.arch === Arch.universal && platform === 'darwin'
      ? ['arm64', 'x64']
      : [arch];
  if (arches.some((value) => !value))
    throw new Error('Unsupported native USB target');
  const appDir = context.packager.info.appDir;
  const usb = require(path.join(appDir, 'node_modules/usb/package.json'));
  const lock = JSON.parse(
    fs.readFileSync(path.join(appDir, 'package-lock.json'), 'utf8'),
  );
  for (const targetArch of arches) {
    const nativeArch = targetArch === 'armv7l' ? 'arm' : targetArch;
    const name = `@node-usb/usb-${platform}-${nativeArch}${suffix}`;
    const pinned = lock.packages[`node_modules/${name}`];
    if (!pinned || usb.optionalDependencies[name] !== pinned.version)
      throw new Error(`Missing locked native dependency: ${name}`);
    const destination = path.join(appDir, 'node_modules', name);
    if (
      fs.existsSync(path.join(destination, 'package.json')) &&
      JSON.parse(
        fs.readFileSync(path.join(destination, 'package.json'), 'utf8'),
      ).version === pinned.version
    )
      continue;
    const temporary = fs.mkdtempSync(
      path.join(os.tmpdir(), 'companion-native-'),
    );
    try {
      const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      const packed = JSON.parse(
        execFileSync(
          npm,
          ['pack', `${name}@${pinned.version}`, '--ignore-scripts', '--json'],
          { cwd: temporary, encoding: 'utf8' },
        ),
      )[0];
      if (packed.integrity !== pinned.integrity)
        throw new Error(`Native dependency integrity mismatch: ${name}`);
      fs.mkdirSync(destination, { recursive: true });
      execFileSync('tar', [
        '-xzf',
        path.join(temporary, packed.filename),
        '--strip-components=1',
        '-C',
        destination,
      ]);
    } finally {
      fs.rmSync(temporary, { recursive: true, force: true });
    }
  }
};
