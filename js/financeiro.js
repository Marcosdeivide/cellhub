
/* =========================================
   CELLHUB - FINANCEIRO
========================================= */


/* =========================================
   CONFIGURAÇÕES
========================================= */

const CHAVE_FINANCEIRO = "movimentacoesFinanceiras";

const elementoGrafico = document.getElementById("graficoFinanceiro");

const elementoReceitas = document.getElementById("totalreceita");
const elementoDespesas = document.getElementById("totaldespesas");
const elementoSaldo = document.getElementById("saidaAtual");
const elementoMovimentacoes = document.getElementById("totalMovimentacao");


/* =========================================
   FORMATAÇÃO
========================================= */

const formatadorMoeda = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
});


function formatarMoeda(valor) {
    return formatadorMoeda.format(valor);
}


function formatarData(data) {
    return [
        data.getFullYear(),
        String(data.getMonth() + 1).padStart(2, "0"),
        String(data.getDate()).padStart(2, "0")
    ].join("-");
}


/* =========================================
   BUSCAR MOVIMENTAÇÕES
========================================= */

function buscarMovimentacoes() {

    try {

        const dados = JSON.parse(
            localStorage.getItem(CHAVE_FINANCEIRO)
        );

        return Array.isArray(dados) ? dados : [];

    } catch (erro) {

        console.error("Erro ao buscar movimentações:", erro);
        return [];

    }

}


/* =========================================
   CALCULAR RESUMO FINANCEIRO
========================================= */

function calcularResumoFinanceiro() {

    const movimentacoes = buscarMovimentacoes();

    let receitas = 0;
    let despesas = 0;

    movimentacoes.forEach(item => {

        const valor = Number(item.valor);

        if (!Number.isFinite(valor) || valor < 0) return;

        if (item.tipo === "receita") {
            receitas += valor;
        }

        if (item.tipo === "despesa") {
            despesas += valor;
        }

    });

    const saldo = receitas - despesas;

    return {
        receitas,
        despesas,
        saldo,
        totalMovimentacoes: movimentacoes.length
    };

}


/* =========================================
   ATUALIZAR CARDS
========================================= */

function atualizarCardsFinanceiros() {

    const resumo = calcularResumoFinanceiro();

    elementoReceitas.textContent = formatarMoeda(resumo.receitas);

    elementoDespesas.textContent = formatarMoeda(resumo.despesas);

    elementoSaldo.textContent = formatarMoeda(resumo.saldo);

    elementoMovimentacoes.textContent = resumo.totalMovimentacoes;

    // Cor do saldo conforme o resultado
    elementoSaldo.style.color = resumo.saldo < 0
        ? "#f87171"
        : "#4ade80";

}


/* =========================================
   OBTER ÚLTIMOS 7 DIAS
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


/* =========================================
   PLUGIN DE ESTADO VAZIO
========================================= */

const mensagemVazia = {

    id: "mensagemVazia",

    afterDraw(chart) {

        const datasets = chart.data.datasets;

        const possuiDados = datasets.some(dataset =>
            dataset.data.some(valor => Number(valor) > 0)
        );

        if (possuiDados) return;

        const { ctx, chartArea } = chart;

        if (!chartArea) return;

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


/* =========================================
   CRIAR GRÁFICO
========================================= */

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
   ATUALIZAR GRÁFICO
========================================= */

function atualizarGraficoFinanceiro() {

    const movimentacoes = buscarMovimentacoes();
    const dias = obterUltimosDias();

    const receitas = [];
    const despesas = [];

    dias.forEach(dia => {

        const dataAtual = formatarData(dia);

        let totalReceitas = 0;
        let totalDespesas = 0;

        movimentacoes.forEach(item => {

            if (item.data !== dataAtual) return;

            const valor = Number(item.valor);

            if (!Number.isFinite(valor) || valor < 0) return;

            if (item.tipo === "receita") {
                totalReceitas += valor;
            }

            if (item.tipo === "despesa") {
                totalDespesas += valor;
            }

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

function atualizarFinanceiro() {

    atualizarCardsFinanceiros();
    atualizarGraficoFinanceiro();

}


/* =========================================
   INICIALIZAÇÃO
========================================= */

atualizarFinanceiro();


/* Atualiza caso os dados mudem em outra aba */

window.addEventListener("storage", evento => {

    if (evento.key === CHAVE_FINANCEIRO || evento.key === null) {
        atualizarFinanceiro();
    }

});
