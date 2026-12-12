import { db, nowIso } from '../db.js';
import { computeTopupUsdCents } from '../poketo.js';
import { debitWalletBalance, InsufficientBalanceError } from '../wallet.js';
import {
  getDueBillings, updateBillingAfterCharge, suspendBilling,
  getCloudInstance, updateInstanceStatus, softDeleteInstance, logEvent,
} from './cloudDb.js';
import { agentStopInstance, agentDeleteInstance } from './agentClient.js';
import type { CloudInstanceBilling } from '../../shared/cloud.js';

const GRACE_PERIOD_MS = 3 * 24 * 60 * 60 * 1000;
const DELETE_AFTER_SUSPEND_MS = 30 * 24 * 60 * 60 * 1000;

let timer: ReturnType<typeof setInterval> | null = null;

export function startCloudBillingJob() {
  if (timer) return;
  const run = () => {
    try {
      processDueBillings();
      processSuspendedInstances();
    } catch (err) {
      console.error('[cloud-billing] job failed', err);
    }
  };
  setTimeout(() => run(), 30_000).unref?.();
  timer = setInterval(run, 6 * 60 * 60 * 1000);
  timer.unref?.();
}

function processDueBillings() {
  const due = getDueBillings();
  if (due.length === 0) return;

  for (const billing of due) {
    try {
      chargeInstance(billing);
    } catch (err) {
      console.error(`[cloud-billing] failed to process ${billing.instance_id}`, err);
    }
  }
}

function chargeInstance(billing: CloudInstanceBilling) {
  const instance = getCloudInstance(billing.instance_id);
  if (!instance || instance.status === 'deleted') return;

  const priceCents = computeTopupUsdCents(billing.price_idr);

  try {
    const result = debitWalletBalance({
      userId: instance.user_id,
      amountCents: priceCents,
      kind: 'cloud_subscription',
      note: `Cloud ${instance.plan} — ${instance.id}`,
    });

    updateBillingAfterCharge(billing.instance_id, `tx_${Date.now()}`);
    logEvent(billing.instance_id, 'billed', `Charged ${billing.price_idr} IDR (${priceCents} cents) from wallet`);
    console.log(`[cloud-billing] charged ${instance.id} — ${priceCents} cents`);
  } catch (err) {
    if (err instanceof InsufficientBalanceError || (err as any).status === 402) {
      suspendInstance(instance.id, billing);
    } else {
      throw err;
    }
  }
}

function suspendInstance(instanceId: string, billing: CloudInstanceBilling) {
  suspendBilling(instanceId);
  updateInstanceStatus(instanceId, 'stopped', 'Insufficient wallet balance');
  logEvent(instanceId, 'suspended', 'Wallet balance insufficient for renewal');

  try {
    agentStopInstance(instanceId);
  } catch (err) {
    console.error(`[cloud-billing] failed to stop ${instanceId}`, err);
  }

  console.log(`[cloud-billing] suspended ${instanceId} — insufficient balance`);
}

function processSuspendedInstances() {
  const suspended = db.prepare(`
    SELECT b.*, i.user_id FROM cloud_instance_billing b
    JOIN cloud_instances i ON i.id = b.instance_id
    WHERE b.suspended = 1 AND i.deleted_at IS NULL
  `).all() as Array<CloudInstanceBilling & { user_id: string }>;

  const now = Date.now();

  for (const row of suspended) {
    const periodEnd = new Date(row.current_period_end).getTime();
    const elapsed = now - periodEnd;

    if (elapsed > DELETE_AFTER_SUSPEND_MS) {
      deleteInstance(row.instance_id);
    }
  }
}

function deleteInstance(instanceId: string) {
  try {
    agentDeleteInstance(instanceId);
  } catch {}

  softDeleteInstance(instanceId);
  logEvent(instanceId, 'auto_deleted', 'Instance deleted after 30 days of suspended billing');
  console.log(`[cloud-billing] auto-deleted ${instanceId} after grace period`);
}
