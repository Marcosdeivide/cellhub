const express = require("express");
const router = express.Router();
const db = require("../config/database");

function numero(valor) {
    const resultado = Number(valor || 0);
    return Number.isFinite(resultado) ? resultado : 0;
}

function mapearOS(body) {
    return {
        numero: body.numero || null,
        data: body.data || new Date().toISOString().slice(0, 10),
        cliente: body.cliente || "",
        telefone: body.telefone || "",
        marca: body.marca || "",
        modelo: body.modelo || "",
        imei: body.imei || "",
        defeito: body.defeito || "",
        diagnostico: body.diagnostico || "",
        servico: body.servico || "",
        responsavel: body.responsavel || "",
        status: body.status || "Aguardando",
        valor_pecas: numero(body.valorPecas),
        mao_obra: numero(body.maoObra),
        desconto: numero(body.desconto),
        valor_pago: numero(body.valorPago),
        observacoes: body.observacoes || "",
        cliente_id: body.clienteId || null
    };
}

// LISTAR ORDENS
router.get("/", async (req, res) => {
    try {
        const resultado = await db.query(
            `SELECT *
             FROM ordens_servico
             WHERE empresa_id = $1
             ORDER BY id DESC`,
            [req.empresaId]
        );

        res.json(resultado.rows);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao consultar ordens de serviço." });
    }
});

// BUSCAR UMA ORDEM
router.get("/:id", async (req, res) => {
    try {
        const resultado = await db.query(
            `SELECT *
             FROM ordens_servico
             WHERE id = $1 AND empresa_id = $2`,
            [req.params.id, req.empresaId]
        );

        if (!resultado.rowCount) {
            return res.status(404).json({ erro: "Ordem não encontrada." });
        }

        res.json(resultado.rows[0]);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao consultar ordem." });
    }
});

// CADASTRAR ORDEM
router.post("/", async (req, res) => {
    const client = await db.connect();

    try {
        const dados = mapearOS(req.body);

        if (!dados.cliente.trim()) {
            return res.status(400).json({
                erro: "O nome do cliente é obrigatório."
            });
        }

        if (dados.valor_pecas < 0 || dados.mao_obra < 0 ||
            dados.desconto < 0 || dados.valor_pago < 0) {
            return res.status(400).json({
                erro: "Os valores da ordem não podem ser negativos."
            });
        }

        const total = dados.valor_pecas + dados.mao_obra - dados.desconto;

        if (dados.valor_pago > total) {
            return res.status(400).json({
                erro: "O valor pago não pode ser maior que o total da ordem."
            });
        }

        await client.query("BEGIN");

        const colunas = Object.keys(dados);
        const valores = Object.values(dados);

        colunas.push("empresa_id");
        valores.push(req.empresaId);

        const placeholders = valores.map((_, i) => `$${i + 1}`);

        const resultado = await client.query(
            `INSERT INTO ordens_servico (${colunas.join(", ")})
             VALUES (${placeholders.join(", ")})
             RETURNING *`,
            valores
        );

        const ordem = resultado.rows[0];

        // Registra o pagamento inicial, caso exista.
        if (dados.valor_pago > 0) {
            const pagamento = await client.query(
                `INSERT INTO pagamentos
                 (empresa_id, ordem_servico_id, valor, forma_pagamento, status, observacao)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 RETURNING id`,
                [
                    req.empresaId,
                    ordem.id,
                    dados.valor_pago,
                    req.body.formaPagamento || "Não informado",
                    "confirmado",
                    "Pagamento registrado no cadastro da OS."
                ]
            );

            await client.query(
                `INSERT INTO movimentacoes_financeiras
                 (empresa_id, tipo, descricao, valor, data, origem, origem_id, pagamento_id)
                 VALUES ($1, 'receita', $2, $3, CURRENT_DATE, 'ordem_servico', $4, $5)`,
                [
                    req.empresaId,
                    `Pagamento da OS ${ordem.numero || ordem.id}`,
                    dados.valor_pago,
                    ordem.id,
                    pagamento.rows[0].id
                ]
            );
        }

        await client.query("COMMIT");

        res.status(201).json(ordem);
    } catch (erro) {
        await client.query("ROLLBACK");
        console.error(erro);
        res.status(500).json({ erro: "Erro ao cadastrar ordem de serviço." });
    } finally {
        client.release();
    }
});

// EDITAR ORDEM
router.put("/:id", async (req, res) => {
    const client = await db.connect();

    try {
        const dados = mapearOS(req.body);

        if (!dados.cliente.trim()) {
            return res.status(400).json({
                erro: "O nome do cliente é obrigatório."
            });
        }

        const total = dados.valor_pecas + dados.mao_obra - dados.desconto;

        if (
            dados.valor_pecas < 0 ||
            dados.mao_obra < 0 ||
            dados.desconto < 0 ||
            dados.valor_pago < 0 ||
            dados.valor_pago > total
        ) {
            return res.status(400).json({
                erro: "Confira os valores informados na ordem."
            });
        }

        await client.query("BEGIN");

        const atual = await client.query(
            `SELECT *
             FROM ordens_servico
             WHERE id = $1 AND empresa_id = $2
             FOR UPDATE`,
            [req.params.id, req.empresaId]
        );

        if (!atual.rowCount) {
            await client.query("ROLLBACK");
            return res.status(404).json({ erro: "Ordem não encontrada." });
        }

        const pagamentos = await client.query(
            `SELECT COALESCE(SUM(valor), 0) AS total
             FROM pagamentos
             WHERE ordem_servico_id = $1
               AND empresa_id = $2
               AND status = 'confirmado'`,
            [req.params.id, req.empresaId]
        );

        const totalRecebido = Number(pagamentos.rows[0].total);

        if (dados.valor_pago < totalRecebido) {
            await client.query("ROLLBACK");

            return res.status(400).json({
                erro: "O valor pago não pode ser reduzido abaixo dos pagamentos já registrados."
            });
        }

        const campos = Object.keys(dados);
        const valores = campos.map((campo) => dados[campo]);

        const atualizacoes = campos.map(
            (campo, index) => `${campo} = $${index + 1}`
        );

        valores.push(req.params.id);
        valores.push(req.empresaId);

        const resultado = await client.query(
            `UPDATE ordens_servico
             SET ${atualizacoes.join(", ")},
                 atualizado_em = CURRENT_TIMESTAMP
             WHERE id = $${valores.length - 1}
               AND empresa_id = $${valores.length}
             RETURNING *`,
            valores
        );

        // Se o usuário informar um novo valor pago, registra somente a diferença.
        const diferenca = dados.valor_pago - totalRecebido;

        if (diferenca > 0) {
            const pagamento = await client.query(
                `INSERT INTO pagamentos
                 (empresa_id, ordem_servico_id, valor, forma_pagamento, status, observacao)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 RETURNING id`,
                [
                    req.empresaId,
                    req.params.id,
                    diferenca,
                    req.body.formaPagamento || "Não informado",
                    "confirmado",
                    "Pagamento adicional registrado na edição da OS."
                ]
            );

            await client.query(
                `INSERT INTO movimentacoes_financeiras
                 (empresa_id, tipo, descricao, valor, data, origem, origem_id, pagamento_id)
                 VALUES ($1, 'receita', $2, $3, CURRENT_DATE, 'ordem_servico', $4, $5)`,
                [
                    req.empresaId,
                    `Pagamento adicional da OS ${resultado.rows[0].numero || req.params.id}`,
                    diferenca,
                    req.params.id,
                    pagamento.rows[0].id
                ]
            );
        }

        await client.query("COMMIT");

        res.json(resultado.rows[0]);
    } catch (erro) {
        await client.query("ROLLBACK");
        console.error(erro);
        res.status(500).json({ erro: "Erro ao atualizar ordem de serviço." });
    } finally {
        client.release();
    }
});

// EXCLUIR ORDEM
router.delete("/:id", async (req, res) => {
    try {
        const pagamentos = await db.query(
            `SELECT id
             FROM pagamentos
             WHERE ordem_servico_id = $1 AND empresa_id = $2
             LIMIT 1`,
            [req.params.id, req.empresaId]
        );

        if (pagamentos.rowCount) {
            return res.status(409).json({
                erro: "Esta OS possui pagamentos registrados e não pode ser excluída."
            });
        }

        const resultado = await db.query(
            `DELETE FROM ordens_servico
             WHERE id = $1 AND empresa_id = $2
             RETURNING id`,
            [req.params.id, req.empresaId]
        );

        if (!resultado.rowCount) {
            return res.status(404).json({ erro: "Ordem não encontrada." });
        }

        res.json({ mensagem: "Ordem excluída com sucesso." });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao excluir ordem." });
    }
});

module.exports = router;