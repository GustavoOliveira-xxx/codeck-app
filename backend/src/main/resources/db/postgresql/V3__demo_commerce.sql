-- Comércio demonstrativo no PostgreSQL: tabelas isoladas (prefixo demo_), mesmo conteúdo de db/migration/V3.
CREATE TABLE demo_products (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  sku VARCHAR(32) NOT NULL,
  name_pt VARCHAR(120) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  description_pt VARCHAR(400) NOT NULL,
  description_en VARCHAR(400) NOT NULL,
  price_cents INTEGER NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT uk_demo_sku UNIQUE (sku)
);

CREATE TABLE demo_coupons (
  code VARCHAR(32) NOT NULL PRIMARY KEY,
  discount_kind VARCHAR(8) NOT NULL,
  amount INTEGER NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ(3) NULL
);

CREATE TABLE demo_orders (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  user_id VARCHAR(36) NOT NULL,
  status VARCHAR(24) NOT NULL,
  subtotal_cents INTEGER NOT NULL,
  discount_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  coupon_code VARCHAR(32) NULL,
  currency VARCHAR(3) NOT NULL,
  provider VARCHAR(16) NULL,
  provider_session_id VARCHAR(255) NULL,
  checkout_url VARCHAR(600) NULL,
  created_at TIMESTAMPTZ(3) NOT NULL,
  updated_at TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX ix_demo_orders_user ON demo_orders (user_id, created_at);
CREATE INDEX ix_demo_orders_session ON demo_orders (provider_session_id);

CREATE TABLE demo_order_items (
  order_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NOT NULL,
  quantity INTEGER NOT NULL,
  unit_cents INTEGER NOT NULL,
  PRIMARY KEY (order_id, product_id)
);

CREATE TABLE demo_payments (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  order_id VARCHAR(36) NOT NULL,
  provider VARCHAR(16) NOT NULL,
  provider_payment_id VARCHAR(255) NULL,
  status VARCHAR(24) NOT NULL,
  amount_cents INTEGER NOT NULL,
  refunded_cents INTEGER NOT NULL DEFAULT 0,
  failure_reason VARCHAR(200) NULL,
  created_at TIMESTAMPTZ(3) NOT NULL,
  updated_at TIMESTAMPTZ(3) NOT NULL
);
CREATE INDEX ix_demo_payments_order ON demo_payments (order_id);

CREATE TABLE demo_refunds (
  id VARCHAR(36) NOT NULL PRIMARY KEY,
  payment_id VARCHAR(36) NOT NULL,
  amount_cents INTEGER NOT NULL,
  status VARCHAR(24) NOT NULL,
  provider_refund_id VARCHAR(255) NULL,
  created_at TIMESTAMPTZ(3) NOT NULL
);

CREATE TABLE demo_webhook_events (
  event_id VARCHAR(255) NOT NULL PRIMARY KEY,
  provider VARCHAR(16) NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  received_at TIMESTAMPTZ(3) NOT NULL,
  result VARCHAR(200) NULL
);

CREATE TABLE demo_enrollments (
  order_id VARCHAR(36) NOT NULL,
  product_id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  status VARCHAR(16) NOT NULL,
  created_at TIMESTAMPTZ(3) NOT NULL,
  PRIMARY KEY (order_id, product_id)
);

INSERT INTO demo_products (id, sku, name_pt, name_en, description_pt, description_en, price_cents, active) VALUES
('d0000000-0000-0000-0000-000000000001', 'DEMO-JAVA-PRO', 'Mentoria fictícia de Java', 'Fictional Java mentoring', 'Produto fictício para demonstrar o checkout. Não dá acesso a nenhum curso real.', 'Fictional product to demonstrate checkout. It grants no access to real courses.', 14900, TRUE),
('d0000000-0000-0000-0000-000000000002', 'DEMO-FRONT-KIT', 'Kit fictício de front-end', 'Fictional front-end kit', 'Pacote simulado de exercícios extras. Somente demonstração.', 'Simulated pack of extra exercises. Demonstration only.', 7990, TRUE),
('d0000000-0000-0000-0000-000000000003', 'DEMO-SQL-LAB', 'Laboratório fictício de SQL', 'Fictional SQL lab', 'Assinatura simulada de laboratório. Nenhuma cobrança real.', 'Simulated lab subscription. No real charge.', 4990, TRUE),
('d0000000-0000-0000-0000-000000000004', 'DEMO-CK-CAMISETA', 'Camiseta fictícia CK', 'Fictional CK t-shirt', 'Item físico fictício, nunca enviado.', 'Fictional physical item, never shipped.', 5900, TRUE);

INSERT INTO demo_coupons (code, discount_kind, amount, active, expires_at) VALUES
('CK10', 'PERCENT', 10, TRUE, NULL),
('BEMVINDO20', 'FIXED', 2000, TRUE, NULL),
('EXPIRADO', 'PERCENT', 50, TRUE, TIMESTAMPTZ '2020-01-01 00:00:00+00');
