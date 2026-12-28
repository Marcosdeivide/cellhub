const express = require("express");
const router = express.Router();
const db = require("../config/database");

// Status que representam uma OS concluída.
const STATUS_CONCLUIDOS = [
  "concluido",
  "concluída",
  "concluida",
  "concluído",
  "finalizada",
  "finalizado",
  "entregue",
];

// LISTAR MOVIMENTAÇÕES FINANCEIRAS
router.get("/", async (req, res) => {
  try {
    const resultado = await db.query(
      `SELECT
                mf.*,
                cf.nome AS categoria_nome
             FROM movimentacoes_financeiras mf
             LEFT JOIN categorias_financeiras cf
                ON cf.id = mf.categoria_id
               AND cf.empresa_id = mf.empresa_id
             WHERE mf.empresa_id = $1
             ORDER BY mf.data DESC, mf.id DESC`,
      [req.empresaId],
    );

    res.json(resultado.rows);
  } catch (erro) {
    console.error(erro);
    res.status(500).json({
      erro: "Erro ao consultar financeiro.",
    });
  }
});

// LISTAR CONTAS A RECEBER
router.get("/contas-a-receber", async (req, res) => {
  try {
    const resultado = await db.query(
      `SELECT
                os.id,
                os.numero,
                os.data,
                os.cliente,
                os.telefone,
                os.status,
                GREATEST(
                    os.valor_pecas + os.mao_obra - os.desconto
                    - COALESCE(SUM(
                        CASE
                            WHEN p.status = 'confirmado' THEN p.valor
                            ELSE 0
                        END
                    ), 0),
                    0
                ) AS valor_pendente
             FROM ordens_servico os
             LEFT JOIN pagamentos p
                ON p.ordem_servico_id = os.id
               AND p.empresa_id = os.empresa_id
             WHERE os.empresa_id = $1
               AND LOWER(TRIM(os.status)) = ANY($2)
             GROUP BY os.id
             HAVING GREATEST(
                os.valor_pecas + os.mao_obra - os.desconto
                - COALESCE(SUM(
                    CASE
                        WHEN p.status = 'confirmado' THEN p.valor
                        ELSE 0
                    END
                ), 0),
                0
             ) > 0
             ORDER BY os.data DESC, os.id DESC`,
      [req.empresaId, STATUS_CONCLUIDOS],
    );

    res.json(resultado.rows);
  } catch (erro) {
    console.error(erro);
    res.status(500).json({
      erro: "Erro ao consultar contas a receber.",
    });
  }
});

// RESUMO FINANCEIRO
router.get("/resumo", async (req, res) => {
  try {
    const movimentacoes = await db.query(
      `SELECT
                COALESCE(SUM(
                    CASE WHEN tipo = 'receita' THEN valor ELSE 0 END
                ), 0) AS receitas,
                COALESCE(SUM(
                    CASE WHEN tipo = 'despesa' THEN valor ELSE 0 END
                ), 0) AS despesas
             FROM movimentacoes_financeiras
             WHERE empresa_id = $1`,
      [req.empresaId],
    );

    const contas = await db.query(
      `SELECT
                COALESCE(SUM(valor_pendente), 0) AS contas_receber
             FROM (
                SELECT GREATEST(
                    os.valor_pecas + os.mao_obra - os.desconto
                    - COALESCE(SUM(
                        CASE
                            WHEN p.status = 'confirmado' THEN p.valor
                            ELSE 0
                        END
                    ), 0),
                    0
                ) AS valor_pendente
                FROM ordens_servico os
                LEFT JOIN pagamentos p
                    ON p.ordem_servico_id = os.id
                   AND p.empresa_id = os.empresa_id
                WHERE os.empresa_id = $1
                  AND LOWER(TRIM(os.status)) = ANY($2)
                GROUP BY os.id
             ) AS pendencias`,
      [req.empresaId, STATUS_CONCLUIDOS],
    );

    const receitas = Number(movimentacoes.rows[0].receitas);
    const despesas = Number(movimentacoes.rows[0].despesas);
    const contasReceber = Number(contas.rows[0].contas_receber);

    res.json({
      receitas,
      despesas,
      saldo: receitas - despesas,
      movimentacoes: receitas + despesas,
      contasReceber,
    });
  } catch (erro) {
    console.error(erro);
    res.status(500).json({
      erro: "Erro ao gerar resumo financeiro.",
    });
  }
});

// CADASTRAR RECEITA OU DESPESA MANUAL
router.post("/", async (req, res) => {
  try {
    const { tipo, descricao, valor, data, categoriaId } = req.body;

    if (!["receita", "despesa"].includes(tipo)) {
      return res.status(400).json({
        erro: "O tipo deve ser receita ou despesa.",
      });
    }

    if (!descricao || !Number.isFinite(Number(valor)) || Number(valor) <= 0) {
      return res.status(400).json({
        erro: "Informe uma descrição e um valor maior que zero.",
      });
    }

    const resultado = await db.query(
      `INSERT INTO movimentacoes_financeiras
             (empresa_id, tipo, descricao, valor, data, origem, categoria_id)
             VALUES ($1, $2, $3, $4, $5, 'manual', $6)
             RETURNING *`,
      [
        req.empresaId,
        tipo,
        descricao,
        Number(valor),
        data || new Date().toISOString().slice(0, 10),
        categoriaId || null,
      ],
    );

    res.status(201).json(resultado.rows[0]);
  } catch (erro) {
    console.error(erro);
    res.status(500).json({
      erro: "Erro ao registrar movimentação.",
    });
  }
});

// EXCLUIR MOVIMENTAÇÃO MANUAL
router.delete("/:id", async (req, res) => {
  try {
    const resultado = await db.query(
      `DELETE FROM movimentacoes_financeiras
             WHERE id = $1
               AND empresa_id = $2
               AND origem = 'manual'
             RETURNING id`,
      [req.params.id, req.empresaId],
    );

    if (!resultado.rowCount) {
      return res.status(404).json({
        erro: "Movimentação manual não encontrada.",
      });
    }

    res.json({
      mensagem: "Movimentação excluída com sucesso.",
    });
  } catch (erro) {
    console.error(erro);
    res.status(500).json({
      erro: "Erro ao excluir movimentação.",
    });
  }
});

module.exports = router;
