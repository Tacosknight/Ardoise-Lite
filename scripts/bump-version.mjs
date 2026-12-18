#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h') || args.length === 0) {
  console.log('Usage: npm run bump -- <x.y.z> [--skip-checks]');
  process.exit(args.length === 0 ? 1 : 0);
}

const version = args[0];
const skipChecks = args.includes('--skip-checks');

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`Invalid SemVer version "${version}". Expected x.y.z (e.g. 1.5.2).`);
  process.exit(1);
}

const root = process.cwd();
const pkgPath = path.join(root, 'package.json');
const appPath = path.join(root, 'app.json');

const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
pkg.version = version;
fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

const app = JSON.parse(fs.readFileSync(appPath, 'utf8'));
app.expo.version = version;
fs.writeFileSync(appPath, `${JSON.stringify(app, null, 2)}\n`);

console.log(`Updated package.json and app.json to v${version}.`);

if (!skipChecks) {
  execSync('npm run typecheck && npm test', { stdio: 'inherit', cwd: root });
}
