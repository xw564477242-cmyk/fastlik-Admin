'use strict';
// Offline regression of actual service code. No app bootstrap, Prisma client,
// engine, database, network, credential, package install or resource lifecycle.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const execution = path.resolve(__dirname, '../../../..');
const completion = path.dirname(execution);
const ts = require(path.join(execution, 'dependency-fix-20261027/project/node_modules/typescript/lib/typescript.js'));
assert.equal(ts.version, '5.7.2');
const sourcePath = '/__FASTLINK_LOCAL_ONLY__/.codex/worktrees/fl-launch-b13/fastlik-backend/src/wallet/wallet-accounting.service.ts';
const sealedPath = path.join(execution, 'combined-continuation-20261027/backend-release/dist-preview/src/wallet/wallet-accounting.service.js');
const catalog = JSON.parse(fs.readFileSync(path.join(completion, 'READ-CATALOG.json'), 'utf8')).catalog;
const accountCatalog = catalog.tables.find(t => t.name === 'WalletAccount');
const allowed = new Set(accountCatalog.columns.filter(c => c.select).map(c => c.name));
const denied = accountCatalog.columns.filter(c => !c.select).map(c => c.name);
assert.deepEqual(denied, ['allowNegative', 'version', 'createdAt']);
const source = fs.readFileSync(sourcePath, 'utf8');
const transpiled = ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  experimentalDecorators: true, emitDecoratorMetadata: false,
}, reportDiagnostics: true });
assert.equal((transpiled.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
class NotFoundException extends Error {
  constructor(message) { super(message); this.name = 'NotFoundException'; this.status = 404; }
}
const common = {
  Injectable: () => target => target, Optional: () => () => undefined,
  Logger: class Logger {}, NotFoundException,
  BadRequestException: Error, ConflictException: Error, InternalServerErrorException: Error,
};
function loadService(code, filename) {
  const module = { exports: {} };
  const stubRequire = name => {
    if (name === '@nestjs/common') return common;
    if (name === '@nestjs/config') return { ConfigService: class ConfigService {} };
    if (name === '@prisma/client') return {
      Prisma: { TransactionIsolationLevel: { Serializable: 'Serializable' } },
      WalletAccountPurpose: { CUSTOMER: 'CUSTOMER' }, WalletAccountStatus: { ACTIVE: 'ACTIVE' },
    };
    if (name === 'node:crypto') return {};
    if (name === '../launch/preview-profile') return { adminOnlyPreview: () => true };
    if (name === '../launch/wallet-readonly-scope') return { walletOnlyPreview: () => false };
    if (name === '../common/config/fastlink-wallet-asset-catalog') return { FASTLINK_WALLET_ASSET_CATALOG: [] };
    if (/^\.\.?\//.test(name)) return Object.freeze({}); // DI/types/unused methods only.
    throw Error('UNEXPECTED_IMPORT_REFUSED: ' + name);
  };
  vm.runInNewContext(code, { module, exports: module.exports, require: stubRequire }, { filename, timeout: 1000 });
  assert.equal(typeof module.exports.WalletAccountingService, 'function');
  return module.exports.WalletAccountingService;
}
const Before = loadService(fs.readFileSync(sealedPath, 'utf8'), sealedPath);
const After = loadService(transpiled.outputText, sourcePath);
const plain = x => JSON.parse(JSON.stringify(x));
const account = { id: 'account-A', tenantId: 'tenant-A', environment: 'TEST', purpose: 'CUSTOMER' };
const query = () => ({ environment: 'TEST', limit: 25, offset: 0 });
function client({ row = account, items = [], total = items.length, failLookup, failOperations } = {}) {
  const calls = { accounts: [], lists: [], counts: [] };
  const prisma = {
    walletAccount: { findFirst: async args => {
      calls.accounts.push(plain(args));
      const selected = args.select ? Object.keys(args.select).filter(k => args.select[k]) : accountCatalog.columns.map(c => c.name);
      if (selected.some(c => !allowed.has(c))) throw Error('MOCK_UNAUTHORIZED_COLUMN_SELECTION');
      if (failLookup) throw failLookup;
      if (!row || !Object.entries(args.where).every(([k, v]) => row[k] === v)) return null;
      return Object.fromEntries(selected.map(k => [k, row[k]]));
    } },
    walletOperation: {
      findMany: async args => { calls.lists.push(plain(args)); if (failOperations) throw failOperations; return items; },
      count: async args => { calls.counts.push(plain(args)); return total; },
    },
  };
  for (const name of ['walletTransaction', '$transaction', '$queryRaw', '$executeRaw']) {
    Object.defineProperty(prisma, name, { get() { throw Error('FORBIDDEN_OTHER_DATA_OR_WRITE_PATH'); } });
  }
  return { prisma, calls };
}
function fixed(options) {
  const c = client(options);
  const service = new After(c.prisma, undefined);
  service.balance = () => { throw Error('SHARED_BALANCE_MUST_NOT_BE_USED_FOR_HISTORY'); };
  return { ...c, service };
}
function assertAccountScope(calls) {
  assert.deepEqual(calls.accounts, [{ where: account, select: { id: true } }]);
}
test('sealed before-code reproduces a denied scalar selection under the recorded ACL (Mock, not runtime code)', async () => {
  const { prisma, calls } = client();
  await assert.rejects(new Before(prisma, undefined).history('tenant-A', query(), 'account-A'), /MOCK_UNAUTHORIZED_COLUMN_SELECTION/);
  assert.equal(calls.lists.length + calls.counts.length, 0);
});
test('same scoped account succeeds with id-only lookup and an honest empty operation page', async () => {
  const { service, calls } = fixed();
  assert.deepEqual(plain(await service.history('tenant-A', query(), 'account-A')), {
    items: [], pagination: { total: 0, limit: 25, offset: 0, hasMore: false },
  });
  assertAccountScope(calls);
  assert.deepEqual(calls.lists[0].where, {
    tenantId: 'tenant-A', environment: 'TEST', OR: [{ sourceAccountId: 'account-A' }, { destinationAccountId: 'account-A' }],
  });
});
test('original WalletOperation projection, server filters, ordering and pagination remain intact', async () => {
  const amount = '9007199254740993123.001234567890123456';
  const operation = { id: 'operation-A', tenantId: 'tenant-A', environment: 'TEST', type: 'DEPOSIT', status: 'COMPLETED',
    idempotencyKey: 'synthetic-key', assetCode: 'USD', amount: { toFixed: () => amount }, sourceAccountId: null,
    destinationAccountId: 'account-A', externalReference: null, journalIds: [], failureReason: null,
    createdAt: '2026-10-28T00:00:00.000Z', completedAt: null, updatedAt: '2026-10-28T00:00:00.000Z' };
  const { service, calls } = fixed({ items: [operation], total: 12 });
  const q = { environment: 'TEST', type: 'DEPOSIT', status: 'COMPLETED', assetCode: 'usd', offset: 10, limit: 2 };
  const result = plain(await service.history('tenant-A', q, 'account-A'));
  assertAccountScope(calls);
  assert.equal(result.items[0].amount, amount);
  assert.deepEqual(Object.keys(result.items[0]).sort(), Object.keys(operation).sort());
  assert.deepEqual(result.pagination, { total: 12, limit: 2, offset: 10, hasMore: true });
  assert.deepEqual(calls.lists[0].where, { tenantId: 'tenant-A', environment: 'TEST', type: 'DEPOSIT', status: 'COMPLETED', assetCode: 'USD',
    OR: [{ sourceAccountId: 'account-A' }, { destinationAccountId: 'account-A' }] });
  assert.deepEqual(calls.counts[0].where, calls.lists[0].where);
  assert.deepEqual(calls.lists[0].orderBy, [{ createdAt: 'desc' }, { id: 'desc' }]);
  assert.equal(calls.lists[0].skip, 10); assert.equal(calls.lists[0].take, 2);
  assert.deepEqual(Object.keys(calls.lists[0].select).sort(), Object.keys(operation).sort());
});
for (const [name, row] of [
  ['missing', null], ['other tenant', { ...account, tenantId: 'tenant-B' }],
  ['other environment', { ...account, environment: 'SANDBOX' }], ['noncustomer', { ...account, purpose: 'TREASURY' }],
]) test(name + ' account produces the same 404 and no operation query', async () => {
  const { service, calls } = fixed({ row });
  await assert.rejects(service.history('tenant-A', query(), 'account-A'), { name: 'NotFoundException', status: 404, message: 'Customer wallet account not found' });
  assertAccountScope(calls);
  assert.equal(calls.lists.length + calls.counts.length, 0);
});
test('lookup failure propagates without operation reads or a fallback data source', async () => {
  const err = Error('SYNTHETIC_LOOKUP_FAILURE');
  const { service, calls } = fixed({ failLookup: err });
  await assert.rejects(service.history('tenant-A', query(), 'account-A'), e => e === err);
  assert.equal(calls.lists.length + calls.counts.length, 0);
});
test('operation failure remains an error and never turns into an empty successful page', async () => {
  const err = Error('SYNTHETIC_OPERATION_FAILURE');
  const { service } = fixed({ failOperations: err });
  await assert.rejects(service.history('tenant-A', query(), 'account-A'), e => e === err);
});
test('history without an account keeps the original list and count contract without a lookup', async () => {
  const before = client(); const after = fixed();
  const q = { ...query(), offset: 5, limit: 10 };
  assert.deepEqual(plain(await new Before(before.prisma, undefined).history('tenant-A', q)), plain(await after.service.history('tenant-A', q)));
  assert.deepEqual(before.calls, after.calls);
  assert.equal(after.calls.accounts.length, 0);
});
test('the shared balance implementation is unchanged', () => {
  function tokens(code) {
    const scanner = ts.createScanner(ts.ScriptTarget.ES2022, true, ts.LanguageVariant.Standard, code);
    const out = [];
    for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) out.push(scanner.getTokenText());
    return out;
  }
  assert.deepEqual(tokens(After.prototype.balance.toString()), tokens(Before.prototype.balance.toString()));
});
