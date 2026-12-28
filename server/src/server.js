
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const db = require("./config/database");

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

function empresaAtual(req, res, next) {
    const empresaId = process.env.DEFAULT_EMPRESA_ID;

    if (!empresaId) {
        return res.status(500).json({
            erro: "Configure DEFAULT_EMPRESA_ID no arquivo .env."
        });
    }

    req.empresaId = empresaId;
    next();
}

app.use("/api", empresaAtual);

function tratarErro(res, erro, mensagem = "Erro interno no servidor.") {
    console.error(erro);

    return res.status(500).json({
        erro: mensagem
    });
}

function numeroValido(valor) {
    const numero = Number(valor);
    return Number.isFinite(numero) && numero >= 0 ? numero : null;
}

app.get("/", (req, res) => {
    res.json({
        mensagem: "CellHub API funcionando!",
        status: "online"
    });
});

app.get("/api/health", async (req, res) => {
    try {
        await db.query("SELECT NOW()");
        res.json({ status: "online", banco: "conectado" });
    } catch (erro) {
        tratarErro(res, erro, "Não foi possível conectar ao banco.");
    }
});

/* =========================================
   ESTOQUE
========================================= */

app.get("/api/estoque", async (req, res) => {
    try {
        const resultado = await db.query(
            `SELECT * FROM estoque
             WHERE empresa_id = $1
             ORDER BY criado_em DESC`,
            [req.empresaId]
        );

        res.json(resultado.rows);
    } catch (erro) {
        tratarErro(res, erro);
    }
});

app.post("/api/estoque", async (req, res) => {
    try {
        const {
            nome, modelo, tipo, origem, quantidade,
            status, codigo, custo, preco_venda
        } = req.body;

        if (!nome || !String(nome).trim()) {
            return res.status(400).json({ erro: "Informe o nome da peça." });
        }

        const qtd = Number(quantidade ?? 0);
        const valorCusto = numeroValido(custo ?? 0);
        const valorVenda = numeroValido(preco_venda ?? 0);

        if (!Number.isInteger(qtd) || qtd < 0 ||
            valorCusto === null || valorVenda === null) {
            return res.status(400).json({ erro: "Confira quantidade e valores." });
        }

        const resultado = await db.query(
            `INSERT INTO estoque
            (empresa_id, nome, modelo, tipo, origem, quantidade,
             status, codigo, custo, preco_venda)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
            RETURNING *`,
            [
                req.empresaId,
                String(nome).trim(),
                modelo || null,
                tipo || "outros",
                origem || "loja",
                qtd,
                status || "disponivel",
                codigo || null,
                valorCusto,
                valorVenda
            ]
        );

        res.status(201).json(resultado.rows[0]);
    } catch (erro) {
        tratarErro(res, erro);
    }
});

app.put("/api/estoque/:id", async (req, res) => {
    try {
        const {
            nome, modelo, tipo, origem, quantidade,
            status, codigo, custo, preco_venda
        } = req.body;

        const qtd = Number(quantidade);
        const valorCusto = numeroValido(custo ?? 0);
        const valorVenda = numeroValido(preco_venda ?? 0);

        if (!nome || !Number.isInteger(qtd) || qtd < 0 ||
            valorCusto === null || valorVenda === null) {
            return res.status(400).json({ erro: "Dados inválidos para a peça." });
        }

        const resultado = await db.query(
            `UPDATE estoque SET
                nome = $1, modelo = $2, tipo = $3, origem = $4,
                quantidade = $5, status = $6, codigo = $7,
                custo = $8, preco_venda = $9, atualizado_em = NOW()
             WHERE id = $10 AND empresa_id = $11
             RETURNING *`,
            [
                String(nome).trim(), modelo || null, tipo || "outros",
                origem || "loja", qtd, status || "disponivel",
                codigo || null, valorCusto, valorVenda,
                req.params.id, req.empresaId
            ]
        );

        if (!resultado.rowCount) {
            return res.status(404).json({ erro: "Peça não encontrada." });
        }

        res.json(resultado.rows[0]);
    } catch (erro) {
        tratarErro(res, erro);
    }
});

app.delete("/api/estoque/:id", async (req, res) => {
    try {
        const resultado = await db.query(
            `DELETE FROM estoque
             WHERE id = $1 AND empresa_id = $2
             RETURNING id`,
            [req.params.id, req.empresaId]
        );

        if (!resultado.rowCount) {
            return res.status(404).json({ erro: "Peça não encontrada." });
        }

        res.json({ mensagem: "Peça excluída com sucesso." });
    } catch (erro) {
        if (erro.code === "23503") {
            return res.status(409).json({
                erro: "Esta peça possui movimentações vinculadas e não pode ser excluída."
            });
        }

        tratarErro(res, erro);
    }
});

/* =========================================
   ORDENS DE SERVIÇO
========================================= */

app.get("/api/os", async (req, res) => {
    try {
        const resultado = await db.query(
            `SELECT *,
                (valor_pecas + mao_obra - desconto) AS total,
                (valor_pecas + mao_obra - desconto - valor_pago) AS saldo
             FROM ordens_servico
             WHERE empresa_id = $1
             ORDER BY data_entrada DESC, criado_em DESC`,
            [req.empresaId]
        );

        res.json(resultado.rows);
    } catch (erro) {
        tratarErro(res, erro);
    }
});

app.post("/api/os", async (req, res) => {
    const client = await db.connect();

    try {
        const {
            numero, data, cliente, telefone, marca, modelo, imei,
            defeito, diagnostico, servico, responsavel, status,
            valorPecas, maoObra, desconto, valorPago, observacoes
        } = req.body;

        const pecas = numeroValido(valorPecas ?? 0);
        const mao = numeroValido(maoObra ?? 0);
        const desc = numeroValido(desconto ?? 0);
        const pago = numeroValido(valorPago ?? 0);
        const total = (pecas ?? 0) + (mao ?? 0) - (desc ?? 0);

        if (!numero || !cliente || !telefone || !marca || !modelo || !defeito) {
            return res.status(400).json({ erro: "Preencha os campos obrigatórios da OS." });
        }

        if ([pecas, mao, desc, pago].some(v => v === null) ||
            desc > pecas + mao || pago > total) {
            return res.status(400).json({ erro: "Confira os valores informados na OS." });
        }

        await client.query("BEGIN");

        const resultado = await client.query(
            `INSERT INTO ordens_servico
            (empresa_id, numero, data_entrada, cliente, telefone, marca,
             modelo, imei, defeito, diagnostico, servico, responsavel,
             status, valor_pecas, mao_obra, desconto, valor_pago, observacoes)
            VALUES
            ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
            RETURNING *`,
            [
                req.empresaId, numero, data || new Date().toISOString().slice(0, 10),
                cliente, telefone, marca, modelo, imei || null, defeito,
                diagnostico || null, servico || null, responsavel || null,
                status || "aberta", pecas, mao, desc, pago, observacoes || null
            ]
        );

        const os = resultado.rows[0];

        if (pago > 0) {
            await client.query(
                `INSERT INTO movimentacoes_financeiras
                (empresa_id, tipo, descricao, valor, data, origem_tipo, origem_id)
                VALUES ($1, 'receita', $2, $3, $4, 'ordem_servico', $5)`,
                [
                    req.empresaId,
                    `Recebimento da ${os.numero} - ${os.cliente}`,
                    pago,
                    os.data_entrada,
                    os.id
                ]
            );
        }

        await client.query("COMMIT");
        res.status(201).json(os);
    } catch (erro) {
        await client.query("ROLLBACK");

        if (erro.code === "23505") {
            return res.status(409).json({ erro: "Este número de OS já existe." });
        }

        tratarErro(res, erro);
    } finally {
        client.release();
    }
});

app.put("/api/os/:id", async (req, res) => {
    const client = await db.connect();

    try {
        const {
            numero, data, cliente, telefone, marca, modelo, imei,
            defeito, diagnostico, servico, responsavel, status,
            valorPecas, maoObra, desconto, valorPago, observacoes
        } = req.body;

        const pecas = numeroValido(valorPecas ?? 0);
        const mao = numeroValido(maoObra ?? 0);
        const desc = numeroValido(desconto ?? 0);
        const pago = numeroValido(valorPago ?? 0);
        const total = (pecas ?? 0) + (mao ?? 0) - (desc ?? 0);

        if ([pecas, mao, desc, pago].some(v => v === null) ||
            desc > pecas + mao || pago > total) {
            return res.status(400).json({ erro: "Confira os valores informados na OS." });
        }

        await client.query("BEGIN");

        const resultado = await client.query(
            `UPDATE ordens_servico SET
                numero=$1, data_entrada=$2, cliente=$3, telefone=$4,
                marca=$5, modelo=$6, imei=$7, defeito=$8, diagnostico=$9,
                servico=$10, responsavel=$11, status=$12, valor_pecas=$13,
                mao_obra=$14, desconto=$15, valor_pago=$16,
                observacoes=$17, atualizado_em=NOW()
             WHERE id=$18 AND empresa_id=$19
             RETURNING *`,
            [
                numero, data, cliente, telefone, marca, modelo, imei || null,
                defeito, diagnostico || null, servico || null,
                responsavel || null, status, pecas, mao, desc, pago,
                observacoes || null, req.params.id, req.empresaId
            ]
        );

        if (!resultado.rowCount) {
            await client.query("ROLLBACK");
            return res.status(404).json({ erro: "OS não encontrada." });
        }

        const os = resultado.rows[0];

        if (pago > 0) {
            await client.query(
                `INSERT INTO movimentacoes_financeiras
                (empresa_id, tipo, descricao, valor, data, origem_tipo, origem_id)
                VALUES ($1, 'receita', $2, $3, $4, 'ordem_servico', $5)
                ON CONFLICT (empresa_id, origem_tipo, origem_id)
                WHERE origem_tipo = 'ordem_servico' AND tipo = 'receita'
                DO UPDATE SET
                    descricao = EXCLUDED.descricao,
                    valor = EXCLUDED.valor,
                    data = EXCLUDED.data`,
                [
                    req.empresaId,
                    `Recebimento da ${os.numero} - ${os.cliente}`,
                    pago,
                    os.data_entrada,
                    os.id
                ]
            );
        } else {
            await client.query(
                `DELETE FROM movimentacoes_financeiras
                 WHERE empresa_id=$1 AND origem_tipo='ordem_servico'
                 AND origem_id=$2 AND tipo='receita'`,
                [req.empresaId, os.id]
            );
        }

        await client.query("COMMIT");
        res.json(os);
    } catch (erro) {
        await client.query("ROLLBACK");
        tratarErro(res, erro);
    } finally {
        client.release();
    }
});

app.delete("/api/os/:id", async (req, res) => {
    const client = await db.connect();

    try {
        await client.query("BEGIN");

        const resultado = await client.query(
            `DELETE FROM ordens_servico
             WHERE id=$1 AND empresa_id=$2
             RETURNING id`,
            [req.params.id, req.empresaId]
        );

        if (!resultado.rowCount) {
            await client.query("ROLLBACK");
            return res.status(404).json({ erro: "OS não encontrada." });
        }

        await client.query(
            `DELETE FROM movimentacoes_financeiras
             WHERE empresa_id=$1 AND origem_tipo='ordem_servico'
             AND origem_id=$2`,
            [req.empresaId, req.params.id]
        );

        await client.query("COMMIT");
        res.json({ mensagem: "OS excluída com sucesso." });
    } catch (erro) {
        await client.query("ROLLBACK");
        tratarErro(res, erro);
    } finally {
        client.release();
    }
});

/* =========================================
   FINANCEIRO
========================================= */

app.get("/api/financeiro", async (req, res) => {
    try {
        const resultado = await db.query(
            `SELECT * FROM movimentacoes_financeiras
             WHERE empresa_id=$1
             ORDER BY data DESC, criado_em DESC`,
            [req.empresaId]
        );

        const movimentacoes = resultado.rows;

        const receitas = movimentacoes
            .filter(item => item.tipo === "receita")
            .reduce((total, item) => total + Number(item.valor), 0);

        const despesas = movimentacoes
            .filter(item => item.tipo === "despesa")
            .reduce((total, item) => total + Number(item.valor), 0);

        res.json({
            movimentacoes,
            resumo: {
                receitas,
                despesas,
                saldo: receitas - despesas,
                totalMovimentacoes: movimentacoes.length
            }
        });
    } catch (erro) {
        tratarErro(res, erro);
    }
});

app.post("/api/financeiro/despesas", async (req, res) => {
    try {
        const { descricao, valor, data } = req.body;
        const valorNumerico = numeroValido(valor);

        if (!descricao || !String(descricao).trim() || valorNumerico === null || valorNumerico <= 0) {
            return res.status(400).json({ erro: "Informe descrição e valor válido." });
        }

        const resultado = await db.query(
            `INSERT INTO movimentacoes_financeiras
            (empresa_id, tipo, descricao, valor, data)
            VALUES ($1, 'despesa', $2, $3, $4)
            RETURNING *`,
            [req.empresaId, String(descricao).trim(), valorNumerico, data || new Date().toISOString().slice(0, 10)]
        );

        res.status(201).json(resultado.rows[0]);
    } catch (erro) {
        tratarErro(res, erro);
    }
});

/* =========================================
   DASHBOARD
========================================= */

app.get("/api/dashboard", async (req, res) => {
    try {
        const [ordens, financeiro] = await Promise.all([
            db.query(
                `SELECT
                    COUNT(*)::int AS total,
                    COUNT(*) FILTER (
                        WHERE status IN ('aberta','em_andamento','aguardando_peca','aguardando_aprovacao')
                    )::int AS em_processo,
                    COUNT(*) FILTER (
                        WHERE status IN ('concluida','entregue')
                    )::int AS finalizados
                 FROM ordens_servico
                 WHERE empresa_id=$1`,
                [req.empresaId]
            ),
            db.query(
                `SELECT COALESCE(SUM(valor),0) AS faturamento
                 FROM movimentacoes_financeiras
                 WHERE empresa_id=$1 AND tipo='receita'
                 AND date_trunc('month', data) = date_trunc('month', CURRENT_DATE)`,
                [req.empresaId]
            )
        ]);

        const ultimos = await db.query(
            `SELECT cliente, marca, modelo, status, data_entrada
             FROM ordens_servico
             WHERE empresa_id=$1
             ORDER BY criado_em DESC
             LIMIT 5`,
            [req.empresaId]
        );

        res.json({
            metricas: {
                totalReparos: ordens.rows[0].total,
                emProcesso: ordens.rows[0].em_processo,
                finalizados: ordens.rows[0].finalizados,
                faturamento: Number(financeiro.rows[0].faturamento)
            },
            ultimosReparos: ultimos.rows
        });
    } catch (erro) {
        tratarErro(res, erro);
    }
});

app.listen(PORT, () => {
    console.log(`CellHub API rodando em http://localhost:${PORT}`);
});
