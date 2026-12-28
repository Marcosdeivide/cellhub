
const API_URL = "http://localhost:3000/api/estoque";

let pecas = [];

const elementos = {
    tabela: document.getElementById("estoqueTableBody"),
    vazio: document.getElementById("estoqueVazio"),

    total: document.getElementById("totalPecas"),
    clientes: document.getElementById("pecasClientes"),
    loja: document.getElementById("pecasLoja"),
    manutencao: document.getElementById("pecasManutencao"),

    busca: document.getElementById("buscarPeca"),
    filtroTipo: document.getElementById("filtroTipo"),
    filtroOrigem: document.getElementById("filtroOrigem"),
    filtroStatus: document.getElementById("filtroStatus"),

    botaoAdicionar: document.getElementById("btnAdicionarPeca"),
    modal: document.getElementById("modalEstoque"),
    formulario: document.getElementById("formEstoque"),
    tituloModal: document.getElementById("tituloModalEstoque"),
    botaoSalvar: document.getElementById("salvarPeca"),

    id: document.getElementById("pecaId"),
    nome: document.getElementById("nomePeca"),
    modelo: document.getElementById("modeloPeca"),
    codigo: document.getElementById("codigoPeca"),
    tipo: document.getElementById("tipoPeca"),
    origem: document.getElementById("origemPeca"),
    quantidade: document.getElementById("quantidadePeca"),
    quantidadeMinima: document.getElementById("quantidadeMinimaPeca"),
    status: document.getElementById("statusPeca"),
    custo: document.getElementById("custoPeca"),
    precoVenda: document.getElementById("precoVendaPeca"),
    observacao: document.getElementById("observacaoPeca")
};

// =========================================
// UTILITÁRIOS
// =========================================

function escaparHTML(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, caractere => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[caractere]);
}

function normalizar(valor) {
    return String(valor ?? "").toLowerCase().replaceAll("_", "-");
}

function formatarMoeda(valor) {
    return Number(valor || 0).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function nomeTipo(tipo) {
    const tipos = {
        tela: "Tela",
        bateria: "Bateria",
        conector: "Conector",
        camera: "Câmera",
        outros: "Outros"
    };

    return tipos[normalizar(tipo)] || tipo || "-";
}

function nomeStatus(status) {
    const statusMap = {
        disponivel: "Disponível",
        "em-uso": "Em uso",
        manutencao: "Manutenção"
    };

    return statusMap[normalizar(status)] || status || "-";
}

async function requisicao(url, opcoes = {}) {
    const resposta = await fetch(url, {
        ...opcoes,
        headers: {
            "Content-Type": "application/json",
            ...opcoes.headers
        }
    });

    const dados = await resposta.json().catch(() => ({}));

    if (!resposta.ok) {
        throw new Error(dados.erro || "Não foi possível concluir a operação.");
    }

    return dados;
}

// =========================================
// CARREGAR ESTOQUE
// =========================================

async function carregarEstoque() {
    try {
        pecas = await requisicao(API_URL);

        renderizarEstoque();
        atualizarIndicadores();

    } catch (erro) {
        console.error("Erro ao carregar estoque:", erro);
        alert("Não foi possível carregar o estoque: " + erro.message);
    }
}

// =========================================
// INDICADORES
// =========================================

function atualizarIndicadores() {
    const quantidadeTotal = lista =>
        lista.reduce((total, peca) => total + Number(peca.quantidade || 0), 0);

    elementos.total.textContent = quantidadeTotal(pecas);

    elementos.clientes.textContent = quantidadeTotal(
        pecas.filter(peca => normalizar(peca.origem) === "cliente")
    );

    elementos.loja.textContent = quantidadeTotal(
        pecas.filter(peca => normalizar(peca.origem) === "loja")
    );

    elementos.manutencao.textContent = quantidadeTotal(
        pecas.filter(peca => normalizar(peca.status) === "manutencao")
    );
}

// =========================================
// FILTROS
// =========================================

function obterPecasFiltradas() {
    const busca = elementos.busca.value.toLowerCase().trim();
    const tipo = normalizar(elementos.filtroTipo.value);
    const origem = normalizar(elementos.filtroOrigem.value);
    const status = normalizar(elementos.filtroStatus.value);

    return pecas.filter(peca => {
        const correspondeBusca = [
            peca.nome,
            peca.modelo,
            peca.codigo
        ].some(valor => String(valor || "").toLowerCase().includes(busca));

        const correspondeTipo = !tipo || normalizar(peca.tipo) === tipo;
        const correspondeOrigem = !origem || normalizar(peca.origem) === origem;
        const correspondeStatus = !status || normalizar(peca.status) === status;

        return correspondeBusca &&
            correspondeTipo &&
            correspondeOrigem &&
            correspondeStatus;
    });
}

// =========================================
// RENDERIZAR TABELA
// =========================================

function renderizarEstoque() {
    const lista = obterPecasFiltradas();

    elementos.tabela.innerHTML = lista.map(peca => {
        const origem = normalizar(peca.origem);
        const status = normalizar(peca.status);

        return `
            <tr>
                <td>${escaparHTML(peca.nome)}</td>
                <td>${escaparHTML(peca.modelo || "-")}</td>
                <td>${escaparHTML(nomeTipo(peca.tipo))}</td>

                <td>
                    <span class="badge-origem badge-${origem === "cliente" ? "cliente" : "loja"}">
                        ${origem === "cliente" ? "Cliente" : "Loja"}
                    </span>
                </td>

                <td>${Number(peca.quantidade || 0)}</td>

                <td>
                    <span class="badge-status status-${escaparHTML(status)}">
                        ${escaparHTML(nomeStatus(status))}
                    </span>
                </td>

                <td>${escaparHTML(peca.codigo || "-")}</td>

                <td>
                    <div class="acoes-estoque">
                        <button
                            type="button"
                            class="btn-acao"
                            data-acao="editar"
                            data-id="${Number(peca.id)}"
                            title="Editar peça"
                        >
                            <i class="fa-solid fa-pen"></i>
                        </button>

                        <button
                            type="button"
                            class="btn-acao btn-excluir-estoque"
                            data-acao="excluir"
                            data-id="${Number(peca.id)}"
                            title="Excluir peça"
                        >
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");

    elementos.vazio.style.display = lista.length ? "none" : "flex";
}

// =========================================
// MODAL
// =========================================

function abrirModal(peca = null) {
    elementos.formulario.reset();

    elementos.id.value = "";
    elementos.quantidadeMinima.value = 0;
    elementos.custo.value = 0;
    elementos.precoVenda.value = 0;
    elementos.origem.value = "loja";
    elementos.status.value = "disponivel";

    if (peca) {
        elementos.tituloModal.textContent = "Editar peça";

        elementos.id.value = peca.id;
        elementos.nome.value = peca.nome || "";
        elementos.modelo.value = peca.modelo || "";
        elementos.codigo.value = peca.codigo || "";
        elementos.tipo.value = normalizar(peca.tipo);
        elementos.origem.value = normalizar(peca.origem);
        elementos.quantidade.value = peca.quantidade ?? 0;
        elementos.quantidadeMinima.value = peca.quantidade_minima ?? 0;
        elementos.status.value = normalizar(peca.status);
        elementos.custo.value = peca.custo ?? 0;
        elementos.precoVenda.value = peca.preco_venda ?? 0;
        elementos.observacao.value = peca.observacao || "";

    } else {
        elementos.tituloModal.textContent = "Adicionar peça";
    }

    elementos.modal.classList.add("active");
}

function fecharModal() {
    elementos.modal.classList.remove("active");
}

// =========================================
// CADASTRAR / EDITAR
// =========================================

elementos.formulario.addEventListener("submit", async evento => {
    evento.preventDefault();

    const id = elementos.id.value;

    const dados = {
        nome: elementos.nome.value.trim(),
        modelo: elementos.modelo.value.trim(),
        codigo: elementos.codigo.value.trim(),
        tipo: elementos.tipo.value,
        origem: elementos.origem.value,
        quantidade: Number(elementos.quantidade.value),
        quantidade_minima: Number(elementos.quantidadeMinima.value || 0),
        status: elementos.status.value,
        custo: Number(elementos.custo.value || 0),
        preco_venda: Number(elementos.precoVenda.value || 0),
        observacao: elementos.observacao.value.trim()
    };

    if (
        dados.quantidade < 0 ||
        dados.quantidade_minima < 0 ||
        dados.custo < 0 ||
        dados.preco_venda < 0
    ) {
        alert("Os valores não podem ser negativos.");
        return;
    }

    elementos.botaoSalvar.disabled = true;

    try {
        const url = id ? `${API_URL}/${id}` : API_URL;
        const metodo = id ? "PUT" : "POST";

        await requisicao(url, {
            method: metodo,
            body: JSON.stringify(dados)
        });

        fecharModal();
        await carregarEstoque();

        alert(id ? "Peça atualizada com sucesso!" : "Peça cadastrada com sucesso!");

    } catch (erro) {
        console.error(erro);
        alert("Erro ao salvar peça: " + erro.message);

    } finally {
        elementos.botaoSalvar.disabled = false;
    }
});

// =========================================
// AÇÕES DA TABELA
// =========================================

elementos.tabela.addEventListener("click", async evento => {
    const botao = evento.target.closest("button[data-acao]");

    if (!botao) return;

    const id = Number(botao.dataset.id);
    const acao = botao.dataset.acao;

    const peca = pecas.find(item => Number(item.id) === id);

    if (!peca) return;

    if (acao === "editar") {
        abrirModal(peca);
        return;
    }

    if (acao === "excluir") {
        const confirmar = confirm(
            `Deseja realmente excluir "${peca.nome}"?`
        );

        if (!confirmar) return;

        try {
            await requisicao(`${API_URL}/${id}`, {
                method: "DELETE"
            });

            await carregarEstoque();

            alert("Peça excluída com sucesso!");

        } catch (erro) {
            alert("Não foi possível excluir: " + erro.message);
        }
    }
});

// =========================================
// EVENTOS
// =========================================

elementos.botaoAdicionar.addEventListener("click", () => {
    abrirModal();
});

document.getElementById("fecharModalEstoque")
    .addEventListener("click", fecharModal);

document.getElementById("cancelarModalEstoque")
    .addEventListener("click", fecharModal);

elementos.modal.addEventListener("click", evento => {
    if (evento.target === elementos.modal) {
        fecharModal();
    }
});

[
    elementos.busca,
    elementos.filtroTipo,
    elementos.filtroOrigem,
    elementos.filtroStatus
].forEach(elemento => {
    elemento.addEventListener("input", renderizarEstoque);
    elemento.addEventListener("change", renderizarEstoque);
});

// =========================================
// INICIALIZAÇÃO
// =========================================

carregarEstoque();
