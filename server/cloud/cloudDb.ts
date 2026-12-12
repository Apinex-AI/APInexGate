import { db, id, nowIso } from '../db.js';
import type { CloudInstance, CloudInstanceBilling, CloudInstanceStatus, CloudPlanKey } from '../../shared/cloud.js';

const createTables = db.transaction(() => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS cloud_instances (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      plan TEXT NOT NULL DEFAULT 'starter',
      status TEXT NOT NULL DEFAULT 'provisioning',
      telegram_bot_token TEXT NOT NULL DEFAULT '',
      telegram_user_id TEXT NOT NULL DEFAULT '',
      container_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      last_error TEXT
    );

    CREATE TABLE IF NOT EXISTS cloud_instance_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      instance_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      details TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (instance_id) REFERENCES cloud_instances(id)
    );

    CREATE TABLE IF NOT EXISTS cloud_instance_billing (
      instance_id TEXT PRIMARY KEY,
      price_idr INTEGER NOT NULL,
      current_period_start TEXT NOT NULL,
      current_period_end TEXT NOT NULL,
      last_charge_at TEXT,
      last_charge_tx TEXT,
      suspended INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (instance_id) REFERENCES cloud_instances(id)
    );

    CREATE INDEX IF NOT EXISTS idx_cloud_instances_user ON cloud_instances(user_id);
    CREATE INDEX IF NOT EXISTS idx_cloud_instance_events_instance ON cloud_instance_events(instance_id);
  `);
});

createTables();

export function createCloudInstance(userId: string, plan: CloudPlanKey, telegramBotToken: string, telegramUserId: string): CloudInstance {
  const instanceId = id('ci');
  const containerName = `tc-${instanceId}`;
  const now = nowIso();
  const instance: CloudInstance = {
    id: instanceId,
    user_id: userId,
    plan,
    status: 'provisioning',
    telegram_bot_token: telegramBotToken,
    telegram_user_id: telegramUserId,
    container_name: containerName,
    created_at: now,
    updated_at: now,
    deleted_at: null,
    last_error: null,
  };

  db.prepare(`INSERT INTO cloud_instances (id, user_id, plan, status, telegram_bot_token, telegram_user_id, container_name, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    instance.id, instance.user_id, instance.plan, instance.status,
    instance.telegram_bot_token, instance.telegram_user_id, instance.container_name,
    instance.created_at, instance.updated_at
  );

  logEvent(instanceId, 'created', `Instance created with plan ${plan}`);
  return instance;
}

export function createCloudBilling(instanceId: string, priceIdr: number): CloudInstanceBilling {
  const now = nowIso();
  const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const billing: CloudInstanceBilling = {
    instance_id: instanceId,
    price_idr: priceIdr,
    current_period_start: now,
    current_period_end: periodEnd,
    last_charge_at: null,
    last_charge_tx: null,
    suspended: 0,
  };

  db.prepare(`INSERT INTO cloud_instance_billing (instance_id, price_idr, current_period_start, current_period_end)
    VALUES (?, ?, ?, ?)`).run(instanceId, priceIdr, now, periodEnd);

  return billing;
}

export function getCloudInstance(instanceId: string): CloudInstance | null {
  return db.prepare('SELECT * FROM cloud_instances WHERE id = ? AND deleted_at IS NULL').get(instanceId) as CloudInstance | null;
}

export function getUserCloudInstances(userId: string): CloudInstance[] {
  return db.prepare('SELECT * FROM cloud_instances WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC').all(userId) as CloudInstance[];
}

export function updateInstanceStatus(instanceId: string, status: CloudInstanceStatus, error?: string): void {
  const now = nowIso();
  db.prepare('UPDATE cloud_instances SET status = ?, updated_at = ?, last_error = ? WHERE id = ?')
    .run(status, now, error || null, instanceId);
}

export function setInstanceContainer(instanceId: string, containerName: string): void {
  db.prepare('UPDATE cloud_instances SET container_name = ?, updated_at = ? WHERE id = ?')
    .run(containerName, nowIso(), instanceId);
}

export function softDeleteInstance(instanceId: string): void {
  const now = nowIso();
  db.prepare('UPDATE cloud_instances SET status = ?, deleted_at = ?, updated_at = ? WHERE id = ?')
    .run('deleted', now, now, instanceId);
}

export function logEvent(instanceId: string, eventType: string, details?: string): void {
  db.prepare('INSERT INTO cloud_instance_events (instance_id, event_type, details, created_at) VALUES (?, ?, ?, ?)')
    .run(instanceId, eventType, details || null, nowIso());
}

export function getInstanceEvents(instanceId: string, limit = 50): { event_type: string; details: string; created_at: string }[] {
  return db.prepare('SELECT event_type, details, created_at FROM cloud_instance_events WHERE instance_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(instanceId, limit) as any[];
}

export function getCloudBilling(instanceId: string): CloudInstanceBilling | null {
  return db.prepare('SELECT * FROM cloud_instance_billing WHERE instance_id = ?').get(instanceId) as CloudInstanceBilling | null;
}

export function updateBillingAfterCharge(instanceId: string, txId: string): void {
  const now = nowIso();
  const nextPeriod = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`UPDATE cloud_instance_billing SET last_charge_at = ?, last_charge_tx = ?, current_period_start = ?, current_period_end = ?, suspended = 0
    WHERE instance_id = ?`).run(now, txId, now, nextPeriod, instanceId);
}

export function suspendBilling(instanceId: string): void {
  db.prepare('UPDATE cloud_instance_billing SET suspended = 1 WHERE instance_id = ?').run(instanceId);
}

export function getDueBillings(): CloudInstanceBilling[] {
  const now = nowIso();
  return db.prepare(`SELECT b.* FROM cloud_instance_billing b
    JOIN cloud_instances i ON i.id = b.instance_id
    WHERE b.current_period_end < ? AND b.suspended = 0 AND i.deleted_at IS NULL AND i.status != 'deleted'`).all(now) as CloudInstanceBilling[];
}
