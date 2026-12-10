BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS knowledge_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (brand_id, category, title)
);

CREATE TABLE IF NOT EXISTS knowledge_entry_embeddings (
  policy_id UUID PRIMARY KEY REFERENCES knowledge_entries(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  content_hash TEXT NOT NULL,
  embedding vector(1536) NOT NULL,
  embedding_model TEXT NOT NULL,
  indexed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS knowledge_entry_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id UUID,
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'deleted', 'imported', 'restored')),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  change_reason TEXT,
  changed_by_agent_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  order_id TEXT NOT NULL,
  order_status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender TEXT NOT NULL CHECK (sender IN ('customer', 'agent', 'ai')),
  content TEXT NOT NULL,
  idempotency_key UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  customer_message TEXT NOT NULL,
  retrieved_context TEXT NOT NULL,
  ai_response TEXT,
  agent_edited_response TEXT,
  final_response TEXT,
  model TEXT,
  latency_ms INTEGER,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  provider_error TEXT,
  estimated_cost_usd NUMERIC(16, 8),
  decision_trace JSONB,
  output_format TEXT NOT NULL DEFAULT 'chat' CHECK (output_format IN ('chat', 'email', 'phone_script')),
  retrieval_method TEXT NOT NULL DEFAULT 'keyword' CHECK (retrieval_method IN ('keyword', 'pgvector', 'hybrid')),
  approved_by_agent_id UUID,
  approved_at TIMESTAMPTZ,
  agent_feedback TEXT CHECK (agent_feedback IN ('accepted', 'edited', 'rejected')),
  feedback_note TEXT,
  feedback_agent_id UUID,
  feedback_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE messages ADD COLUMN IF NOT EXISTS idempotency_key UUID;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS model TEXT;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS latency_ms INTEGER;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS prompt_tokens INTEGER;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS completion_tokens INTEGER;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS provider_error TEXT;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS estimated_cost_usd NUMERIC(16, 8);
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS decision_trace JSONB;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS output_format TEXT NOT NULL DEFAULT 'chat';
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS retrieval_method TEXT NOT NULL DEFAULT 'keyword';
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS approved_by_agent_id UUID;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS agent_feedback TEXT;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS feedback_note TEXT;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS feedback_agent_id UUID;
ALTER TABLE ai_logs ADD COLUMN IF NOT EXISTS feedback_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key TEXT PRIMARY KEY,
  request_count INTEGER NOT NULL,
  window_started_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'agent' CHECK (role IN ('admin', 'agent')),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  subject_agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (action IN ('agent_created', 'role_changed', 'agent_activated', 'agent_deactivated')),
  details JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'knowledge_versions_changed_by_agent_fk') THEN
    ALTER TABLE knowledge_entry_versions
      ADD CONSTRAINT knowledge_versions_changed_by_agent_fk
      FOREIGN KEY (changed_by_agent_id) REFERENCES agents(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_logs_feedback_agent_fk') THEN
    ALTER TABLE ai_logs
      ADD CONSTRAINT ai_logs_feedback_agent_fk
      FOREIGN KEY (feedback_agent_id) REFERENCES agents(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_logs_approved_by_agent_fk') THEN
    ALTER TABLE ai_logs
      ADD CONSTRAINT ai_logs_approved_by_agent_fk
      FOREIGN KEY (approved_by_agent_id) REFERENCES agents(id) ON DELETE SET NULL;
  END IF;
END;
$$;

ALTER TABLE knowledge_entry_versions DROP CONSTRAINT IF EXISTS knowledge_entry_versions_action_check;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'knowledge_versions_action_check') THEN
    ALTER TABLE knowledge_entry_versions ADD CONSTRAINT knowledge_versions_action_check
      CHECK (action IN ('created', 'updated', 'deleted', 'imported', 'restored'));
  END IF;
END;
$$;

ALTER TABLE conversations ADD COLUMN IF NOT EXISTS support_status TEXT NOT NULL DEFAULT 'open';
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'normal';
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS assigned_agent_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'messages_idempotency_key_unique') THEN
    ALTER TABLE messages ADD CONSTRAINT messages_idempotency_key_unique UNIQUE (idempotency_key);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversations_assigned_agent_fk') THEN
    ALTER TABLE conversations ADD CONSTRAINT conversations_assigned_agent_fk
      FOREIGN KEY (assigned_agent_id) REFERENCES agents(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversations_support_status_check') THEN
    ALTER TABLE conversations ADD CONSTRAINT conversations_support_status_check
      CHECK (support_status IN ('open', 'pending', 'resolved'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversations_priority_check') THEN
    ALTER TABLE conversations ADD CONSTRAINT conversations_priority_check
      CHECK (priority IN ('normal', 'high', 'urgent'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ai_logs_feedback_check') THEN
    ALTER TABLE ai_logs ADD CONSTRAINT ai_logs_feedback_check
      CHECK (agent_feedback IS NULL OR agent_feedback IN ('accepted', 'edited', 'rejected'));
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS conversation_assignment_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  actor_agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  previous_agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  new_agent_id UUID REFERENCES agents(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_entries_brand_id ON knowledge_entries (brand_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_entries_brand_category ON knowledge_entries (brand_id, category);
CREATE INDEX IF NOT EXISTS idx_knowledge_embeddings_brand ON knowledge_entry_embeddings (brand_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_embeddings_hnsw ON knowledge_entry_embeddings USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS idx_knowledge_versions_brand_time ON knowledge_entry_versions (brand_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_knowledge_versions_entry_time ON knowledge_entry_versions (entry_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_knowledge_entries_unique_title ON knowledge_entries (brand_id, category, title);
CREATE INDEX IF NOT EXISTS idx_conversations_brand_id ON conversations (brand_id);
CREATE INDEX IF NOT EXISTS idx_conversations_customer_id ON conversations (customer_id);
CREATE INDEX IF NOT EXISTS idx_conversations_inbox ON conversations (brand_id, support_status, priority, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversations_assigned_agent ON conversations (assigned_agent_id, support_status);
CREATE INDEX IF NOT EXISTS idx_conversation_assignment_logs_thread ON conversation_assignment_logs (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_logs_conversation_id ON ai_logs (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_logs_feedback ON ai_logs (agent_feedback, feedback_at DESC);
CREATE INDEX IF NOT EXISTS idx_agents_active_email ON agents (email) WHERE active = TRUE;
CREATE INDEX IF NOT EXISTS idx_agent_audit_logs_created_at ON agent_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_audit_logs_subject ON agent_audit_logs (subject_agent_id, created_at DESC);

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS knowledge_entries_set_updated_at ON knowledge_entries;
CREATE TRIGGER knowledge_entries_set_updated_at
  BEFORE UPDATE ON knowledge_entries
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS agents_set_updated_at ON agents;
CREATE TRIGGER agents_set_updated_at
  BEFORE UPDATE ON agents
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_entry_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_entry_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_assignment_logs ENABLE ROW LEVEL SECURITY;

-- Browser access through Supabase's Data API is denied. The Next.js server
-- connects to PostgreSQL using DATABASE_URL and applies app-managed sessions.
DROP POLICY IF EXISTS "Brands: allow authenticated read write" ON brands;
DROP POLICY IF EXISTS "Knowledge entries: allow authenticated read write" ON knowledge_entries;
DROP POLICY IF EXISTS "Customers: allow authenticated read write" ON customers;
DROP POLICY IF EXISTS "Conversations: allow authenticated read write" ON conversations;
DROP POLICY IF EXISTS "Messages: allow authenticated read write" ON messages;
DROP POLICY IF EXISTS "AI logs: allow authenticated read write" ON ai_logs;
REVOKE ALL ON brands, knowledge_entries, knowledge_entry_embeddings, customers, conversations, messages, ai_logs, agents FROM PUBLIC, anon, authenticated;
REVOKE ALL ON knowledge_entry_versions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON rate_limit_buckets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON agent_audit_logs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON conversation_assignment_logs FROM PUBLIC, anon, authenticated;

COMMIT;
