
/* =========================================
   CELLHUB - FINANCEIRO
   Integração com PostgreSQL via API
========================================= */

const API_URL = "http://localhost:3000/api/financeiro";

const elementoGrafico = document.getElementById("graficoFinanceiro");
const elementoReceitas = document.getElementById("totalreceita");
const elementoDespesas = document.getElementById("totaldespesas");
const elementoSaldo = document.getElementById("saidaAtual");
const elementoMovimentacoes = document.getElementById("totalMovimentacao");

const formatadorMoeda = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
});

function formatarMoeda(valor) {
    return formatadorMoeda.format(Number(valor) || 0);
}

function normalizarData(data) {
    if (!data) return "";

    if (typeof data === "string" && /^\d{4}-\d{2}-\d{2}/.test(data)) {
        return data.substring(0, 10);
    }

    const dataConvertida = new Date(data);

    if (Number.isNaN(dataConvertida.getTime())) return "";

    const ano = dataConvertida.getFullYear();
    const mes = String(dataConvertida.getMonth() + 1).padStart(2, "0");
    const dia = String(dataConvertida.getDate()).padStart(2, "0");

    return `${ano}-${mes}-${dia}`;
}

/* =========================================
   GRÁFICO
========================================= */

const mensagemVazia = {
    id: "mensagemVazia",

    afterDraw(chart) {
        const possuiDados = chart.data.datasets.some(dataset =>
            dataset.data.some(valor => Number(valor) > 0)
        );

        if (possuiDados || !chart.chartArea) return;

        const { ctx, chartArea } = chart;

        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#94a3b8";
        ctx.font = "13px Poppins";

        ctx.fillText(
            "Nenhuma movimentação nos últimos 7 dias",
            (chartArea.left + chartArea.right) / 2,
            (chartArea.top + chartArea.bottom) / 2
        );

        ctx.restore();
    }
};

const graficoFinanceiro = new Chart(elementoGrafico, {
    type: "line",

    data: {
        labels: [],

        datasets: [
            {
                label: "Receitas",
                data: [],
                borderColor: "#8b5cf6",
                backgroundColor: "rgba(139, 92, 246, 0.12)",
                borderWidth: 3,
                pointRadius: 4,
                pointHoverRadius: 6,
                tension: 0.4,
                fill: true
            },
            {
                label: "Despesas",
                data: [],
                borderColor: "#f97316",
                backgroundColor: "rgba(249, 115, 22, 0.10)",
                borderWidth: 3,
                pointRadius: 4,
                pointHoverRadius: 6,
                tension: 0.4,
                fill: true
            }
        ]
    },

    plugins: [mensagemVazia],

    options: {
        responsive: true,
        maintainAspectRatio: false,

        interaction: {
            intersect: false,
            mode: "index"
        },

        plugins: {
            legend: {
                position: "top",
                labels: {
                    color: "#f8fafc",
                    usePointStyle: true,
                    padding: 20,
                    font: {
                        family: "Poppins",
                        size: 11
                    }
                }
            },

            tooltip: {
                callbacks: {
                    label(context) {
                        return `${context.dataset.label}: ${formatarMoeda(context.parsed.y)}`;
                    }
                }
            }
        },

        scales: {
            x: {
                ticks: {
                    color: "#94a3b8",
                    font: {
                        family: "Poppins",
                        size: 10
                    }
                },
                grid: {
                    color: "rgba(255,255,255,0.04)"
                }
            },

            y: {
                beginAtZero: true,
                ticks: {
                    color: "#94a3b8",
                    callback(valor) {
                        return formatarMoeda(valor);
                    },
                    font: {
                        family: "Poppins",
                        size: 10
                    }
                },
                grid: {
                    color: "rgba(255,255,255,0.05)"
                }
            }
        }
    }
});

/* =========================================
   BUSCAR DADOS NA API
========================================= */

async function buscarMovimentacoes() {
    const resposta = await fetch(API_URL);

    if (!resposta.ok) {
        throw new Error("Não foi possível carregar as movimentações.");
    }

    const dados = await resposta.json();

    if (!Array.isArray(dados)) {
        throw new Error("Formato de movimentações inválido.");
    }

    return dados;
}

async function buscarResumo() {
    const resposta = await fetch(`${API_URL}/resumo`);

    if (!resposta.ok) {
        throw new Error("Não foi possível carregar o resumo financeiro.");
    }

    return await resposta.json();
}

/* =========================================
   ATUALIZAR CARDS
========================================= */

function atualizarCards(resumo, movimentacoes) {
    const receitas = Number(resumo.receitas) || 0;
    const despesas = Number(resumo.despesas) || 0;
    const saldo = Number(resumo.saldo) || 0;
    const contasReceber = Number(resumo.contasReceber) || 0;

    elementoReceitas.textContent = formatarMoeda(receitas);
    elementoDespesas.textContent = formatarMoeda(despesas);
    elementoSaldo.textContent = formatarMoeda(saldo);
    elementoMovimentacoes.textContent = movimentacoes.length;

    elementoSaldo.style.color = saldo < 0
        ? "#f87171"
        : "#4ade80";

    // Atualiza o card de contas a receber, caso exista no HTML.
    const elementoContasReceber = document.getElementById("contasReceber");

    if (elementoContasReceber) {
        elementoContasReceber.textContent = formatarMoeda(contasReceber);
    }

    console.log("Resumo financeiro:", resumo);
}

/* =========================================
   ATUALIZAR GRÁFICO
========================================= */

function obterUltimosDias() {
    const dias = [];

    for (let i = 6; i >= 0; i--) {
        const data = new Date();

        data.setHours(0, 0, 0, 0);
        data.setDate(data.getDate() - i);

        dias.push(data);
    }

    return dias;
}

function atualizarGrafico(movimentacoes) {
    const dias = obterUltimosDias();

    const receitas = [];
    const despesas = [];

    dias.forEach(dia => {
        const ano = dia.getFullYear();
        const mes = String(dia.getMonth() + 1).padStart(2, "0");
        const numeroDia = String(dia.getDate()).padStart(2, "0");

        const dataAtual = `${ano}-${mes}-${numeroDia}`;

        let totalReceitas = 0;
        let totalDespesas = 0;

        movimentacoes.forEach(item => {
            if (normalizarData(item.data) !== dataAtual) return;

            const valor = Number(item.valor);

            if (!Number.isFinite(valor) || valor < 0) return;

            if (item.tipo === "receita") totalReceitas += valor;
            if (item.tipo === "despesa") totalDespesas += valor;
        });

        receitas.push(totalReceitas);
        despesas.push(totalDespesas);
    });

    graficoFinanceiro.data.labels = dias.map(dia =>
        dia.toLocaleDateString("pt-BR", {
            day: "2-digit",
            month: "2-digit"
        })
    );

    graficoFinanceiro.data.datasets[0].data = receitas;
    graficoFinanceiro.data.datasets[1].data = despesas;

    graficoFinanceiro.update();
}

/* =========================================
   ATUALIZAR FINANCEIRO
========================================= */

async function atualizarFinanceiro() {
    try {
        const [movimentacoes, resumo] = await Promise.all([
            buscarMovimentacoes(),
            buscarResumo()
        ]);

        atualizarCards(resumo, movimentacoes);
        atualizarGrafico(movimentacoes);

    } catch (erro) {
        console.error("Erro no financeiro:", erro);

        elementoMovimentacoes.textContent = "Erro";

        alert(
            "Não foi possível carregar os dados financeiros. Verifique se o servidor está ligado."
        );
    }
}

/* =========================================
   INICIALIZAÇÃO
========================================= */

atualizarFinanceiro();
