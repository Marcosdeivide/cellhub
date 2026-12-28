const express = require("express");
const router = express.Router();
const db = require("../config/database");

const camposPermitidos = [
    "nome",
    "tipo",
    "origem",
    "quantidade",
    "quantidade_minima",
    "status",
    "observacao",
    "modelo",
    "codigo",
    "custo",
    "preco_venda"
];

function montarDados(body) {
    const dados = {};

    camposPermitidos.forEach((campo) => {
        if (body[campo] !== undefined) {
            dados[campo] = body[campo];
        }
    });

    return dados;
}

// LISTAR ESTOQUE
router.get("/", async (req, res) => {
    try {
        const resultado = await db.query(
            `SELECT *
             FROM estoque
             WHERE empresa_id = $1
             ORDER BY id DESC`,
            [req.empresaId]
        );

        res.json(resultado.rows);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao consultar estoque." });
    }
});

// BUSCAR PEÇA
router.get("/:id", async (req, res) => {
    try {
        const resultado = await db.query(
            `SELECT *
             FROM estoque
             WHERE id = $1 AND empresa_id = $2`,
            [req.params.id, req.empresaId]
        );

        if (!resultado.rowCount) {
            return res.status(404).json({ erro: "Peça não encontrada." });
        }

        res.json(resultado.rows[0]);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao consultar peça." });
    }
});

// CADASTRAR PEÇA
router.post("/", async (req, res) => {
    try {
        const dados = montarDados(req.body);

        if (!dados.nome || !dados.tipo) {
            return res.status(400).json({
                erro: "Nome e tipo da peça são obrigatórios."
            });
        }

        const colunas = Object.keys(dados);
        const valores = Object.values(dados);

        colunas.push("empresa_id");
        valores.push(req.empresaId);

        const placeholders = valores.map((_, i) => `$${i + 1}`);

        const resultado = await db.query(
            `INSERT INTO estoque (${colunas.join(", ")})
             VALUES (${placeholders.join(", ")})
             RETURNING *`,
            valores
        );

        res.status(201).json(resultado.rows[0]);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao cadastrar peça." });
    }
});

// EDITAR PEÇA
router.put("/:id", async (req, res) => {
    try {
        const dados = montarDados(req.body);
        const campos = Object.keys(dados);

        if (!campos.length) {
            return res.status(400).json({
                erro: "Nenhum campo válido foi enviado."
            });
        }

        const valores = campos.map((campo) => dados[campo]);

        const atualizacoes = campos.map(
            (campo, index) => `${campo} = $${index + 1}`
        );

        valores.push(req.params.id);
        valores.push(req.empresaId);

        const resultado = await db.query(
            `UPDATE estoque
             SET ${atualizacoes.join(", ")},
                 atualizado_em = CURRENT_TIMESTAMP
             WHERE id = $${valores.length - 1}
               AND empresa_id = $${valores.length}
             RETURNING *`,
            valores
        );

        if (!resultado.rowCount) {
            return res.status(404).json({ erro: "Peça não encontrada." });
        }

        res.json(resultado.rows[0]);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao atualizar peça." });
    }
});

// EXCLUIR PEÇA
router.delete("/:id", async (req, res) => {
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
        console.error(erro);

        if (erro.code === "23503") {
            return res.status(409).json({
                erro: "Esta peça possui movimentações ou vínculos e não pode ser excluída."
            });
        }

        res.status(500).json({ erro: "Erro ao excluir peça." });
    }
});

module.exports = router;