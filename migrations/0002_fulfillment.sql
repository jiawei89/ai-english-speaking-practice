-- Stripe fulfillment ledger (shared by /api/pay/webhook and the relay mount).
-- orders_and_plans keeps its entitlement role (activePlan); the new columns
-- carry the provider order so grants dedupe by order and refunds/cancellations
-- find the exact row.
ALTER TABLE orders_and_plans ADD COLUMN order_id TEXT;
ALTER TABLE orders_and_plans ADD COLUMN stripe_event_id TEXT;
ALTER TABLE orders_and_plans ADD COLUMN stripe_payment_intent TEXT;
ALTER TABLE orders_and_plans ADD COLUMN stripe_subscription_id TEXT;
ALTER TABLE orders_and_plans ADD COLUMN stripe_price_id TEXT;
ALTER TABLE orders_and_plans ADD COLUMN amount_usd REAL;
ALTER TABLE orders_and_plans ADD COLUMN currency TEXT;
ALTER TABLE orders_and_plans ADD COLUMN livemode INTEGER;
ALTER TABLE orders_and_plans ADD COLUMN refunded_at TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS orders_and_plans_order_id_unique ON orders_and_plans (order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_and_plans_google_status ON orders_and_plans (google_id, status);
CREATE INDEX IF NOT EXISTS orders_and_plans_payment_intent ON orders_and_plans (stripe_payment_intent) WHERE stripe_payment_intent IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_and_plans_subscription ON orders_and_plans (stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;
-- Same schema the platform relay module creates; pre-creating it here means the
-- direct webhook path dedupes event ids in the same table the relay uses.
CREATE TABLE IF NOT EXISTS shipsite_relay_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at_ms INTEGER NOT NULL
);
