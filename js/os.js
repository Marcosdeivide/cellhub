/* CellHub | Ordens de Serviço
 * Nesta primeira versão, os dados ficam no localStorage.
 * Quando a API estiver pronta, substituiremos o OSRepository por chamadas fetch.
 */
(() => {
  "use strict";

  const STORAGE_KEY = "cellhub.ordensServico.v1";
  const STATUS_LABELS = {
    aberta: "Aberta",
    em_andamento: "Em andamento",
    aguardando_peca: "Aguardando peça",
    aguardando_aprovacao: "Aguardando aprovação",
    concluida: "Concluída",
    entregue: "Entregue",
    cancelada: "Cancelada",
  };

  const $ = (id) => document.getElementById(id);
  const money = (value) =>
    Number(value || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  const today = () => new Date().toISOString().slice(0, 10);
  const escapeHTML = (value = "") =>
    String(value).replace(
      /[&<>"']/g,
      (char) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#039;",
        })[char],
    );

  // Camada de persistência isolada para facilitar a futura troca por API REST.
  const OSRepository = {
    async getAll() {
      try {
        const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        return Array.isArray(data) ? data : [];
      } catch (error) {
        console.error("Não foi possível ler as ordens salvas:", error);
        return [];
      }
    },
    async saveAll(items) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    },
  };

  let ordens = [];
  const modal = $("modalOS");
  const form = $("formOS");

  function calculate(os) {
    const total = Math.max(
      0,
      Number(os.valorPecas || 0) +
        Number(os.maoObra || 0) -
        Number(os.desconto || 0),
    );
    const pago = Math.min(total, Math.max(0, Number(os.valorPago || 0)));
    return { total, pago, saldo: Math.max(0, total - pago) };
  }

  function nextNumber() {
    const max = ordens.reduce((highest, item) => {
      const number = Number(String(item.numero || "").replace(/\D/g, ""));
      return Math.max(highest, number || 0);
    }, 0);
    return `OS-${String(max + 1).padStart(4, "0")}`;
  }

  function renderMetrics() {
    $("totalOS").textContent = ordens.length;
    $("osAndamento").textContent = ordens.filter(
      (os) => os.status === "em_andamento",
    ).length;
    $("osConcluidas").textContent = ordens.filter((os) =>
      ["concluida", "entregue"].includes(os.status),
    ).length;
    $("osAguardando").textContent = ordens.filter((os) =>
      ["aguardando_peca", "aguardando_aprovacao"].includes(os.status),
    ).length;
  }

  function renderTable() {
    const query = $("campoBusca").value.trim().toLocaleLowerCase("pt-BR");
    const status = $("filtroStatus").value;
    const filtered = ordens.filter((os) => {
      const searchable = [
        os.numero,
        os.cliente,
        os.telefone,
        os.marca,
        os.modelo,
        os.imei,
        os.responsavel,
      ]
        .join(" ")
        .toLocaleLowerCase("pt-BR");
      return (
        (!query || searchable.includes(query)) &&
        (status === "todos" || os.status === status)
      );
    });

    $("listaOS").innerHTML = filtered
      .map((os) => {
        const values = calculate(os);
        return `
        <tr>
          <td><span class="os-number">${escapeHTML(os.numero)}</span></td>
          <td><div class="customer-cell"><strong>${escapeHTML(os.cliente)}</strong><small>${escapeHTML(`${os.marca} ${os.modelo}`)}</small></div></td>
          <td>${os.data ? new Date(`${os.data}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</td>
          <td>${escapeHTML(os.responsavel || "—")}</td>
          <td class="money-cell">${money(values.total)}</td>
          <td class="money-cell">${money(values.saldo)}</td>
          <td><span class="status-pill status-${escapeHTML(os.status)}">${STATUS_LABELS[os.status] || "Aberta"}</span></td>
          <td><div class="row-actions">
            <button class="action-btn" type="button" data-action="edit" data-id="${escapeHTML(os.id)}" title="Editar OS" aria-label="Editar ${escapeHTML(os.numero)}"><i class="fa-solid fa-pen"></i></button>
            <button class="action-btn danger" type="button" data-action="delete" data-id="${escapeHTML(os.id)}" title="Excluir OS" aria-label="Excluir ${escapeHTML(os.numero)}"><i class="fa-solid fa-trash"></i></button>
          </div></td>
        </tr>`;
      })
      .join("");

    const empty = filtered.length === 0;
    $("estadoVazio").classList.toggle("visible", empty);
    $("contadorOS").textContent =
      `${filtered.length} ${filtered.length === 1 ? "ordem" : "ordens"}`;
  }

  function render() {
    renderMetrics();
    renderTable();
  }

  function openModal(os = null) {
    form.reset();
    $("osId").value = os?.id || "";
    $("tituloModal").textContent = os
      ? `Editar ${os.numero}`
      : "Nova ordem de serviço";
    $("numeroOS").value = os?.numero || nextNumber();
    $("dataOS").value = os?.data || today();
    $("clienteOS").value = os?.cliente || "";
    $("telefoneOS").value = os?.telefone || "";
    $("marcaOS").value = os?.marca || "";
    $("modeloOS").value = os?.modelo || "";
    $("imeiOS").value = os?.imei || "";
    $("defeitoOS").value = os?.defeito || "";
    $("diagnosticoOS").value = os?.diagnostico || "";
    $("servicoOS").value = os?.servico || "";
    $("responsavelOS").value = os?.responsavel || "";
    $("statusOS").value = os?.status || "aberta";
    $("valorPecasOS").value = os?.valorPecas ?? 0;
    $("maoObraOS").value = os?.maoObra ?? 0;
    $("descontoOS").value = os?.desconto ?? 0;
    $("valorPagoOS").value = os?.valorPago ?? 0;
    $("observacoesOS").value = os?.observacoes || "";
    updateTotals();
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    $("clienteOS").focus();
  }

  function closeModal() {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
  }

  function updateTotals() {
    const total = Math.max(
      0,
      Number($("valorPecasOS").value || 0) +
        Number($("maoObraOS").value || 0) -
        Number($("descontoOS").value || 0),
    );
    const pago = Math.max(0, Number($("valorPagoOS").value || 0));
    $("previewTotal").textContent = money(total);
    $("previewSaldo").textContent = money(Math.max(0, total - pago));
  }

  function formData() {
    return {
      id:
        $("osId").value ||
        (crypto.randomUUID ? crypto.randomUUID() : `os-${Date.now()}`),
      numero: $("numeroOS").value.trim(),
      data: $("dataOS").value,
      cliente: $("clienteOS").value.trim(),
      telefone: $("telefoneOS").value.trim(),
      marca: $("marcaOS").value.trim(),
      modelo: $("modeloOS").value.trim(),
      imei: $("imeiOS").value.trim(),
      defeito: $("defeitoOS").value.trim(),
      diagnostico: $("diagnosticoOS").value.trim(),
      servico: $("servicoOS").value.trim(),
      responsavel: $("responsavelOS").value.trim(),
      status: $("statusOS").value,
      valorPecas: Number($("valorPecasOS").value || 0),
      maoObra: Number($("maoObraOS").value || 0),
      desconto: Number($("descontoOS").value || 0),
      valorPago: Number($("valorPagoOS").value || 0),
      observacoes: $("observacoesOS").value.trim(),
      updatedAt: new Date().toISOString(),
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const os = formData();
    const values = calculate(os);

    if (os.desconto > os.valorPecas + os.maoObra) {
      alert("O desconto não pode ser maior que o valor dos serviços e peças.");
      return;
    }
    if (os.valorPago > values.total) {
      alert("O valor recebido não pode ser maior que o total da OS.");
      return;
    }

    const existingIndex = ordens.findIndex((item) => item.id === os.id);
    if (existingIndex >= 0) {
      ordens[existingIndex] = { ...ordens[existingIndex], ...os };
    } else {
      os.createdAt = new Date().toISOString();
      ordens.unshift(os);
    }

    await OSRepository.saveAll(ordens);
    closeModal();
    render();
  }

  async function handleTableAction(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const os = ordens.find((item) => item.id === button.dataset.id);
    if (!os) return;

    if (button.dataset.action === "edit") {
      openModal(os);
      return;
    }
    if (button.dataset.action === "delete") {
      const confirmed = confirm(
        `Deseja excluir a ordem ${os.numero}? Esta ação não poderá ser desfeita.`,
      );
      if (!confirmed) return;
      ordens = ordens.filter((item) => item.id !== os.id);
      await OSRepository.saveAll(ordens);
      render();
    }
  }

  function bindEvents() {
    $("btnNovaOS").addEventListener("click", () => openModal());
    $("btnPrimeiraOS").addEventListener("click", () => openModal());
    $("btnFecharModal").addEventListener("click", closeModal);
    $("btnCancelar").addEventListener("click", closeModal);
    $("campoBusca").addEventListener("input", renderTable);
    $("filtroStatus").addEventListener("change", renderTable);
    $("listaOS").addEventListener("click", handleTableAction);
    form.addEventListener("submit", handleSubmit);
    ["valorPecasOS", "maoObraOS", "descontoOS", "valorPagoOS"].forEach((id) => {
      $(id).addEventListener("input", updateTotals);
    });
    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeModal();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && modal.classList.contains("open"))
        closeModal();
    });
  }

  async function init() {
    bindEvents();
    ordens = await OSRepository.getAll();
    render();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
