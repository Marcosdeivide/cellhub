
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS empresas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    nome VARCHAR(150) NOT NULL,
    criado_em TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Empresa de demonstração para desenvolvimento local.
INSERT INTO empresas (nome)
SELECT 'CellHub Demonstração'
WHERE NOT EXISTS (
    SELECT 1 FROM empresas WHERE nome = 'CellHub Demonstração'
);

CREATE TABLE IF NOT EXISTS estoque (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    nome VARCHAR(150) NOT NULL,
    modelo VARCHAR(120),
    tipo VARCHAR(40) NOT NULL DEFAULT 'outros',
    origem VARCHAR(30) NOT NULL DEFAULT 'loja',
    quantidade INTEGER NOT NULL DEFAULT 0 CHECK (quantidade >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'disponivel',
    codigo VARCHAR(80),
    custo NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (custo >= 0),
    preco_venda NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (preco_venda >= 0),
    criado_em TIMESTAMP NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ordens_servico (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    numero VARCHAR(30) NOT NULL,
    data_entrada DATE NOT NULL DEFAULT CURRENT_DATE,
    cliente VARCHAR(100) NOT NULL,
    telefone VARCHAR(20) NOT NULL,
    marca VARCHAR(50) NOT NULL,
    modelo VARCHAR(80) NOT NULL,
    imei VARCHAR(30),
    defeito TEXT NOT NULL,
    diagnostico TEXT,
    servico TEXT,
    responsavel VARCHAR(100),
    status VARCHAR(40) NOT NULL DEFAULT 'aberta',
    valor_pecas NUMERIC(12,2) NOT NULL DEFAULT 0,
    mao_obra NUMERIC(12,2) NOT NULL DEFAULT 0,
    desconto NUMERIC(12,2) NOT NULL DEFAULT 0,
    valor_pago NUMERIC(12,2) NOT NULL DEFAULT 0,
    observacoes TEXT,
    criado_em TIMESTAMP NOT NULL DEFAULT NOW(),
    atualizado_em TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (empresa_id, numero),
    CHECK (valor_pecas >= 0),
    CHECK (mao_obra >= 0),
    CHECK (desconto >= 0),
    CHECK (valor_pago >= 0)
);

CREATE TABLE IF NOT EXISTS movimentacoes_estoque (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    estoque_id UUID NOT NULL REFERENCES estoque(id) ON DELETE RESTRICT,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('entrada', 'saida', 'ajuste')),
    quantidade INTEGER NOT NULL CHECK (quantidade > 0),
    descricao TEXT,
    ordem_servico_id UUID REFERENCES ordens_servico(id) ON DELETE SET NULL,
    criado_em TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS movimentacoes_financeiras (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    empresa_id UUID NOT NULL REFERENCES empresas(id) ON DELETE CASCADE,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('receita', 'despesa')),
    descricao VARCHAR(200) NOT NULL,
    valor NUMERIC(12,2) NOT NULL CHECK (valor >= 0),
    data DATE NOT NULL DEFAULT CURRENT_DATE,
    origem_tipo VARCHAR(30),
    origem_id UUID,
    criado_em TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Uma receita consolidada por OS evita duplicar o valor recebido
-- quando uma ordem é editada.
CREATE UNIQUE INDEX IF NOT EXISTS idx_financeiro_receita_os
ON movimentacoes_financeiras (empresa_id, origem_tipo, origem_id)
WHERE origem_tipo = 'ordem_servico' AND tipo = 'receita';

CREATE INDEX IF NOT EXISTS idx_estoque_empresa
ON estoque (empresa_id);

CREATE INDEX IF NOT EXISTS idx_os_empresa_data
ON ordens_servico (empresa_id, data_entrada DESC);

CREATE INDEX IF NOT EXISTS idx_financeiro_empresa_data
ON movimentacoes_financeiras (empresa_id, data DESC);
