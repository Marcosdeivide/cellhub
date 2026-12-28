const express = require("express");
const router = express.Router();
const db = require("../config/database");

// INDICADORES DO DASHBOARD
router.get("/", async (req, res) => {
    try {
        const [estoque, ordens, financeiro, recentes] = await Promise.all([
            db.query(
                `SELECT
                    COUNT(*) AS total_pecas,
                    COALESCE(SUM(quantidade), 0) AS quantidade_total
                 FROM estoque
                 WHERE empresa_id = $1`,
                [req.empresaId]
            ),

            db.query(
                `SELECT
                    COUNT(*) AS total,
                    COUNT(*) FILTER (
                        WHERE LOWER(status) NOT IN ('concluida', 'concluída', 'finalizada', 'finalizado', 'entregue')
                    ) AS em_andamento,
                    COUNT(*) FILTER (
                        WHERE LOWER(status) IN ('concluida', 'concluída', 'finalizada', 'finalizado', 'entregue')
                    ) AS finalizadas
                 FROM ordens_servico
                 WHERE empresa_id = $1`,
                [req.empresaId]
            ),

            db.query(
                `SELECT
                    COALESCE(SUM(CASE WHEN tipo = 'receita' THEN valor ELSE 0 END), 0) AS receitas,
                    COALESCE(SUM(CASE WHEN tipo = 'despesa' THEN valor ELSE 0 END), 0) AS despesas
                 FROM movimentacoes_financeiras
                 WHERE empresa_id = $1`,
                [req.empresaId]
            ),

            db.query(
                `SELECT
                    id,
                    numero,
                    cliente,
                    marca,
                    modelo,
                    status,
                    data
                 FROM ordens_servico
                 WHERE empresa_id = $1
                 ORDER BY id DESC
                 LIMIT 5`,
                [req.empresaId]
            )
        ]);

        const receitas = Number(financeiro.rows[0].receitas);
        const despesas = Number(financeiro.rows[0].despesas);

        res.json({
            estoque: {
                totalPecas: Number(estoque.rows[0].total_pecas),
                quantidadeTotal: Number(estoque.rows[0].quantidade_total)
            },

            ordens: {
                total: Number(ordens.rows[0].total),
                emAndamento: Number(ordens.rows[0].em_andamento),
                finalizadas: Number(ordens.rows[0].finalizadas)
            },

            financeiro: {
                receitas,
                despesas,
                saldo: receitas - despesas
            },

            ultimasOrdens: recentes.rows
        });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: "Erro ao carregar dashboard." });
    }
});

module.exports = router;