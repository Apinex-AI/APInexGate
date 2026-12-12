export const CLOUD_PLANS = {
  starter: {
    key: 'starter',
    name: 'Starter',
    memory: '512m',
    cpus: '0.5',
    priceIdr: 29_000,
  },
} as const;

export type CloudPlanKey = keyof typeof CLOUD_PLANS;

export const CLOUD_INSTANCE_STATUS = ['provisioning', 'running', 'stopped', 'error', 'deleted'] as const;
export type CloudInstanceStatus = typeof CLOUD_INSTANCE_STATUS[number];

export interface CloudInstance {
  id: string;
  user_id: string;
  plan: CloudPlanKey;
  status: CloudInstanceStatus;
  telegram_bot_token: string;
  telegram_user_id: string;
  container_name: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  last_error: string | null;
}

export interface CloudInstanceBilling {
  instance_id: string;
  price_idr: number;
  current_period_start: string;
  current_period_end: string;
  last_charge_at: string | null;
  last_charge_tx: string | null;
  suspended: number;
}
