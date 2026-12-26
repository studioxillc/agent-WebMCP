#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const PACKAGES_DIR = path.join(REPO_ROOT, 'packages');
const BACKUP_DIR = path.join(REPO_ROOT, '.workspace-protocol-backup');

const DEP_FIELDS = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
];

const IGNORED_DIRS = new Set(['node_modules', 'dist', 'build', '.git']);

function findFiles(dir, predicate) {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findFiles(fullPath, predicate));
    } else if (entry.isFile() && predicate(entry.name, fullPath)) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function resolveWorkspaceSpec(depName, spec, workspaceVersions) {
  if (typeof spec !== 'string' || !spec.startsWith('workspace:')) {
    return spec;
  }

  const rest = spec.slice('workspace:'.length);
  if (!rest) {
    throw new Error(`Invalid workspace protocol specifier "${spec}" for "${depName}"`);
  }

  if (rest === '*' || rest === '^' || rest === '~') {
    const version = workspaceVersions.get(depName);
    if (!version) {
      throw new Error(
        `Cannot resolve "${spec}" for "${depName}": workspace package not found under packages/`,
      );
    }
    return rest === '*' ? version : `${rest}${version}`;
  }

  return rest;
}

function rewrite() {
  const pkgPaths = findFiles(PACKAGES_DIR, (name) => name === 'package.json');

  const workspaceVersions = new Map();
  const parsedPackages = [];

  for (const pkgPath of pkgPaths) {
    const originalBytes = fs.readFileSync(pkgPath);
    const pkg = JSON.parse(originalBytes.toString('utf8'));
    if (typeof pkg.name === 'string' && typeof pkg.version === 'string') {
      workspaceVersions.set(pkg.name, pkg.version);
    }
    parsedPackages.push({ pkgPath, originalBytes, pkg });
  }

  let totalChanges = 0;

  for (const { pkgPath, originalBytes, pkg } of parsedPackages) {
    const relPath = path.relative(REPO_ROOT, pkgPath);
    const changes = [];

    for (const field of DEP_FIELDS) {
      const deps = pkg[field];
      if (!deps || typeof deps !== 'object') {
        continue;
      }

      for (const [depName, spec] of Object.entries(deps)) {
        if (typeof spec !== 'string' || !spec.startsWith('workspace:')) {
          continue;
        }
        const resolved = resolveWorkspaceSpec(depName, spec, workspaceVersions);
        deps[depName] = resolved;
        changes.push({ field, depName, from: spec, to: resolved });
      }
    }

    if (changes.length === 0) {
      continue;
    }

    const backupPath = path.join(BACKUP_DIR, relPath);
    if (!fs.existsSync(backupPath)) {
      fs.mkdirSync(path.dirname(backupPath), { recursive: true });
      fs.writeFileSync(backupPath, originalBytes);
    }

    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

    for (const change of changes) {
      console.log(
        `${relPath}: ${change.field}.${change.depName} "${change.from}" -> "${change.to}"`,
      );
      totalChanges += 1;
    }
  }

  if (totalChanges === 0) {
    console.log('No workspace: protocol dependencies found to rewrite.');
  }
}

function restore() {
  if (!fs.existsSync(BACKUP_DIR)) {
    return;
  }

  const backupFiles = findFiles(BACKUP_DIR, () => true);

  for (const backupFile of backupFiles) {
    const relPath = path.relative(BACKUP_DIR, backupFile);
    const targetPath = path.join(REPO_ROOT, relPath);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.copyFileSync(backupFile, targetPath);
    console.log(`Restored ${relPath}`);
  }

  fs.rmSync(BACKUP_DIR, { recursive: true, force: true });
}

const mode = process.argv[2];

if (mode === 'rewrite') {
  rewrite();
} else if (mode === 'restore') {
  restore();
} else {
  console.error('Usage: node scripts/rewrite-workspace-protocol.mjs <rewrite|restore>');
  process.exit(1);
}
