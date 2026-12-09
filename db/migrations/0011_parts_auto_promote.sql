BEGIN;

-- Persistent application settings (including custom parts auto-promotion configuration)
CREATE TABLE IF NOT EXISTS app_settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO app_settings (key, value)
VALUES ('parts_auto_promote', '{"enabled": false, "threshold": 3}'::jsonb)
ON CONFLICT (key) DO NOTHING;

COMMIT;
