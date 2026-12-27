
const ctx = document.getElementById("graficoFinanceiro");

// Chave utilizada para armazenar as movimentações
const CHAVE_FINANCEIRO = "movimentacoesFinanceiras";

// Datas dos últimos 7 dias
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

// Buscar movimentações no localStorage
function buscarMovimentacoes() {
    try {
        return JSON.parse(
            localStorage.getItem(CHAVE_FINANCEIRO)
        ) || [];
    } catch (erro) {
        console.error("Erro ao buscar movimentações:", erro);
        return [];
    }
}

// Formatar data para comparação
function formatarData(data) {
    return [
        data.getFullYear(),
        String(data.getMonth() + 1).padStart(2, "0"),
        String(data.getDate()).padStart(2, "0")
    ].join("-");
}

// Verificar se existem movimentações
function possuiDados() {
    return buscarMovimentacoes().length > 0;
}

// Plugin para mostrar mensagem quando não existem dados
const mensagemVazia = {
    id: "mensagemVazia",

    afterDraw(chart) {
        if (possuiDados()) return;

        const { ctx, chartArea } = chart;

        if (!chartArea) return;

        ctx.save();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#9ca3af";
        ctx.font = "14px sans-serif";

        ctx.fillText(
            "Nenhuma movimentação registrada",
            (chartArea.left + chartArea.right) / 2,
            (chartArea.top + chartArea.bottom) / 2
        );

        ctx.restore();
    }
};

// Criar gráfico
const graficoFinanceiro = new Chart(ctx, {
    type: "line",

    data: {
        labels: [],

        datasets: [
            {
                label: "Receitas",
                data: [],
                borderColor: "#8b5cf6",
                backgroundColor: "rgba(139, 92, 246, 0.12)",
                tension: 0.4,
                fill: true
            },

            {
                label: "Despesas",
                data: [],
                borderColor: "#f97316",
                backgroundColor: "rgba(249, 115, 22, 0.10)",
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
                labels: {
                    color: "#ffffff"
                }
            }
        },

        scales: {
            x: {
                ticks: {
                    color: "#9ca3af"
                },

                grid: {
                    color: "rgba(255,255,255,0.05)"
                }
            },

            y: {
                beginAtZero: true,

                ticks: {
                    color: "#9ca3af",

                    callback(value) {
                        return "R$ " + value;
                    }
                },

                grid: {
                    color: "rgba(255,255,255,0.05)"
                }
            }
        }
    }
});

// Atualizar gráfico com os dados reais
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

            const valor = Number(item.valor) || 0;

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

// Inicializar
atualizarGraficoFinanceiro();
