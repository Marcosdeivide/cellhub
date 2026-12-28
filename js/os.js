
/* CellHub | Ordens de Serviço
   Integração com API Node.js + PostgreSQL
*/

(() => {
  "use strict";

  const API_URL = "http://localhost:3000/api/os";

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

  let ordens = [];

  const modal = $("modalOS");
  const form = $("formOS");

  const money = (value) =>
    Number(value || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });

  const today = () => {
    const date = new Date();
    const localDate = new Date(
      date.getTime() - date.getTimezoneOffset() * 60000
    );
    return localDate.toISOString().slice(0, 10);
  };

  const escapeHTML = (value = "") =>
    String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    })[char]);

  function normalizeStatus(status) {
    const value = String(status || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\s-]+/g, "_");

    const aliases = {
      aguardando: "aguardando_peca",
      "em_reparo": "em_andamento",
      finalizada: "concluida",
      finalizado: "concluida",
    };

    return aliases[value] || value;
  }

  // Converte os campos do PostgreSQL para o formato do frontend.
  function normalizeOS(os) {
    return {
      id: os.id,
      numero: os.numero,
      data: String(os.data || "").slice(0, 10),
      cliente: os.cliente || "",
      telefone: os.telefone || "",
      marca: os.marca || "",
      modelo: os.modelo || "",
      imei: os.imei || "",
      defeito: os.defeito || "",
      diagnostico: os.diagnostico || "",
      servico: os.servico || "",
      responsavel: os.responsavel || "",
      status: normalizeStatus(os.status),
      valorPecas: Number(os.valor_pecas ?? os.valorPecas ?? 0),
      maoObra: Number(os.mao_obra ?? os.maoObra ?? 0),
      desconto: Number(os.desconto || 0),
      valorPago: Number(os.valor_pago ?? os.valorPago ?? 0),
      observacoes: os.observacoes || "",
    };
  }

  async function apiRequest(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.message ||
        data.error ||
        `Erro na API: ${response.status}`
      );
    }

    return data;
  }

  async function carregarOrdens() {
    try {
      const data = await apiRequest(API_URL);

      ordens = (Array.isArray(data) ? data : data.ordens || [])
        .map(normalizeOS);

      render();
    } catch (error) {
      console.error("Erro ao carregar OS:", error);
      alert("Não foi possível carregar as ordens de serviço. Verifique se o servidor está ligado.");
    }
  }

  function calculate(os) {
    const total = Math.max(
      0,
      Number(os.valorPecas || 0) +
      Number(os.maoObra || 0) -
      Number(os.desconto || 0)
    );

    const pago = Math.max(0, Number(os.valorPago || 0));

    return {
      total,
      pago,
      saldo: Math.max(0, total - pago),
    };
  }

  function nextNumber() {
    const max = ordens.reduce((highest, item) => {
      const number = Number(
        String(item.numero || "").replace(/\D/g, "")
      );

      return Math.max(highest, number || 0);
    }, 0);

    return `OS-${String(max + 1).padStart(4, "0")}`;
  }

  function renderMetrics() {
    $("totalOS").textContent = ordens.length;

    $("osAndamento").textContent = ordens.filter(
      (os) => os.status === "em_andamento"
    ).length;

    $("osConcluidas").textContent = ordens.filter(
      (os) => ["concluida", "entregue"].includes(os.status)
    ).length;

    $("osAguardando").textContent = ordens.filter(
      (os) => [
        "aguardando_peca",
        "aguardando_aprovacao"
      ].includes(os.status)
    ).length;
  }

  function renderTable() {
    const query = $("campoBusca")
      .value.trim().toLocaleLowerCase("pt-BR");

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

    $("listaOS").innerHTML = filtered.map((os) => {
      const values = calculate(os);

      return `
        <tr>
          <td>
            <span class="os-number">
              ${escapeHTML(os.numero)}
            </span>
          </td>

          <td>
            <div class="customer-cell">
              <strong>${escapeHTML(os.cliente)}</strong>
              <small>${escapeHTML(`${os.marca} ${os.modelo}`)}</small>
            </div>
          </td>

          <td>
            ${os.data
              ? new Date(`${os.data}T12:00:00`).toLocaleDateString("pt-BR")
              : "—"}
          </td>

          <td>${escapeHTML(os.responsavel || "—")}</td>

          <td class="money-cell">${money(values.total)}</td>

          <td class="money-cell">${money(values.saldo)}</td>

          <td>
            <span class="status-pill status-${escapeHTML(os.status)}">
              ${STATUS_LABELS[os.status] || escapeHTML(os.status)}
            </span>
          </td>

          <td>
            <div class="row-actions">
              <button
                class="action-btn"
                type="button"
                data-action="edit"
                data-id="${escapeHTML(os.id)}"
                title="Editar OS"
              >
                <i class="fa-solid fa-pen"></i>
              </button>

              <button
                class="action-btn danger"
                type="button"
                data-action="delete"
                data-id="${escapeHTML(os.id)}"
                title="Excluir OS"
              >
                <i class="fa-solid fa-trash"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join("");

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
      Number($("descontoOS").value || 0)
    );

    const pago = Math.max(
      0,
      Number($("valorPagoOS").value || 0)
    );

    $("previewTotal").textContent = money(total);
    $("previewSaldo").textContent = money(
      Math.max(0, total - pago)
    );
  }

  function formData() {
    return {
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
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const os = formData();
    const values = calculate(os);
    const id = $("osId").value;

    if (os.desconto > os.valorPecas + os.maoObra) {
      alert("O desconto não pode ser maior que o valor total.");
      return;
    }

    if (os.valorPago > values.total) {
      alert("O valor recebido não pode ser maior que o total da OS.");
      return;
    }

    try {
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;

      if (id) {
        await apiRequest(`${API_URL}/${id}`, {
          method: "PUT",
          body: JSON.stringify(os),
        });
      } else {
        await apiRequest(API_URL, {
          method: "POST",
          body: JSON.stringify(os),
        });
      }

      closeModal();
      await carregarOrdens();

      alert(id
        ? "Ordem de serviço atualizada com sucesso!"
        : "Ordem de serviço cadastrada com sucesso!");

    } catch (error) {
      console.error("Erro ao salvar OS:", error);
      alert(error.message || "Não foi possível salvar a ordem.");
    } finally {
      const button = form.querySelector('button[type="submit"]');
      button.disabled = false;
    }
  }

  async function handleTableAction(event) {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const os = ordens.find(
      (item) => String(item.id) === button.dataset.id
    );

    if (!os) return;

    if (button.dataset.action === "edit") {
      openModal(os);
      return;
    }

    if (button.dataset.action === "delete") {
      const confirmed = confirm(
        `Deseja excluir a ordem ${os.numero}?`
      );

      if (!confirmed) return;

      try {
        await apiRequest(`${API_URL}/${os.id}`, {
          method: "DELETE",
        });

        await carregarOrdens();

        alert("Ordem excluída com sucesso!");

      } catch (error) {
        console.error("Erro ao excluir OS:", error);
        alert(error.message || "Não foi possível excluir esta ordem.");
      }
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

    [
      "valorPecasOS",
      "maoObraOS",
      "descontoOS",
      "valorPagoOS",
    ].forEach((id) => {
      $(id).addEventListener("input", updateTotals);
    });

    modal.addEventListener("click", (event) => {
      if (event.target === modal) closeModal();
    });

    document.addEventListener("keydown", (event) => {
      if (
        event.key === "Escape" &&
        modal.classList.contains("open")
      ) {
        closeModal();
      }
    });
  }

  async function init() {
    bindEvents();
    await carregarOrdens();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
