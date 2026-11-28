(function () {
  "use strict";

  const state = {
    meta: null,
    allRecords: [],
    filtered: [],
    view: "servidores", // servidores | escolas | sres
    page: 1,
    pageSize: 25,
    search: "",
    sre: "",
    cidade: "",
    area: "",
    status: "",
    sort: "nome_asc",
  };

  // Elementos DOM
  const els = {
    menuToggle: document.getElementById("menuToggle"),
    mainNav: document.getElementById("mainNav"),
    kpiTotal: document.getElementById("kpiTotal"),
    kpiAtualizado: document.getElementById("kpiAtualizado"),
    kpiLocalizados: document.getElementById("kpiLocalizados"),
    kpiPercentual: document.getElementById("kpiPercentual"),
    kpiEscolas: document.getElementById("kpiEscolas"),
    kpiSres: document.getElementById("kpiSres"),
    kpiFolha: document.getElementById("kpiFolha"),
    searchInput: document.getElementById("searchInput"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    sreFilter: document.getElementById("sreFilter"),
    cidadeFilter: document.getElementById("cidadeFilter"),
    areaFilter: document.getElementById("areaFilter"),
    statusFilter: document.getElementById("statusFilter"),
    sortSelect: document.getElementById("sortSelect"),
    shareBtn: document.getElementById("shareBtn"),
    exportBtn: document.getElementById("exportBtn"),
    resetBtn: document.getElementById("resetBtn"),
    resultSummary: document.getElementById("resultSummary"),
    pageSizeWrap: document.getElementById("pageSizeWrap"),
    pageSizeSelect: document.getElementById("pageSizeSelect"),
    resultsContainer: document.getElementById("resultsContainer"),
    paginationNav: document.getElementById("paginationNav"),
    prevPageBtn: document.getElementById("prevPageBtn"),
    nextPageBtn: document.getElementById("nextPageBtn"),
    pageIndicator: document.getElementById("pageIndicator"),
    footerDataInfo: document.getElementById("footerDataInfo"),
    detailModal: document.getElementById("detailModal"),
    closeModalBtn: document.getElementById("closeModalBtn"),
    modalKicker: document.getElementById("modalKicker"),
    modalTitle: document.getElementById("modalTitle"),
    modalBody: document.getElementById("modalBody"),
    modalFooter: document.getElementById("modalFooter"),
    toast: document.getElementById("toast"),
  };

  const numFmt = new Intl.NumberFormat("pt-BR");

  function normalizeText(str) {
    if (!str) return "";
    return String(str)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function parseBrDate(str) {
    if (!str) return 0;
    const parts = str.split("/");
    if (parts.length !== 3) return 0;
    return Number(parts[2] + parts[1] + parts[0]) || 0;
  }

  function formatRefMonth(ym) {
    if (!ym || !ym.includes("-")) return "—";
    const [y, m] = ym.split("-");
    const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
    const idx = parseInt(m, 10) - 1;
    return meses[idx] ? `${meses[idx]}/${y}` : ym;
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      els.toast.classList.add("hidden");
    }, 2800);
  }

  function renderStatusBadge(st) {
    if (st === "EXONERADO") {
      return '<span class="badge badge-danger">Exonerado</span>';
    }
    if (st === "AGUARDANDO_FOLHA") {
      return '<span class="badge badge-warning">Aguardando folha</span>';
    }
    return '<span class="badge badge-success">Localizado</span>';
  }

  // Lê parâmetros da URL (permite links compartilháveis no WhatsApp)
  function readUrlParams() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("q")) state.search = params.get("q");
    if (params.get("sre")) state.sre = params.get("sre");
    if (params.get("cidade")) state.cidade = params.get("cidade");
    if (params.get("area")) state.area = params.get("area");
    if (params.get("status")) state.status = params.get("status");
    if (params.get("view") && ["servidores", "escolas", "sres"].includes(params.get("view"))) {
      state.view = params.get("view");
    }
  }

  function syncUrlParams() {
    const params = new URLSearchParams();
    if (state.search) params.set("q", state.search);
    if (state.sre) params.set("sre", state.sre);
    if (state.cidade) params.set("cidade", state.cidade);
    if (state.area) params.set("area", state.area);
    if (state.status) params.set("status", state.status);
    if (state.view !== "servidores") params.set("view", state.view);
    const qs = params.toString();
    const newUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", newUrl);
  }

  function populateSelect(selectEl, values, defaultLabel) {
    selectEl.innerHTML = "";
    const opt0 = document.createElement("option");
    opt0.value = "";
    opt0.textContent = defaultLabel;
    selectEl.appendChild(opt0);

    values.forEach((v) => {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      selectEl.appendChild(opt);
    });
  }

  function populateFilters() {
    const sres = [...new Set(state.allRecords.map((r) => r.s).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const areas = [...new Set(state.allRecords.map((r) => r.a).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    const cidades = [...new Set(state.allRecords.map((r) => r.ci).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));

    populateSelect(els.sreFilter, sres, `Todas as SREs (${sres.length})`);
    populateSelect(els.areaFilter, areas, `Todas as áreas (${areas.length})`);

    if (cidades.length > 0) {
      els.cidadeFilter.disabled = false;
      populateSelect(els.cidadeFilter, cidades, `Todas as cidades (${cidades.length})`);
    } else {
      els.cidadeFilter.disabled = true;
      populateSelect(els.cidadeFilter, [], "Cidades (rode atualizar_dados.py)");
    }

    // Restaura valores vindos da URL
    els.searchInput.value = state.search;
    els.sreFilter.value = state.sre;
    if (cidades.length > 0) els.cidadeFilter.value = state.cidade;
    els.areaFilter.value = state.area;
    els.statusFilter.value = state.status;
    els.clearSearchBtn.classList.toggle("hidden", !state.search);

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.dataset.view === state.view;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
  }

  function renderKpis() {
    const m = state.meta || {};
    const total = m.total_registros || state.allRecords.length;
    const loc = m.com_escola || 0;
    const pct = total ? ((loc / total) * 100).toFixed(1).replace(".", ",") : "0,0";

    els.kpiTotal.textContent = numFmt.format(total);
    els.kpiAtualizado.textContent = m.atualizado_em ? `Base atualizada em ${m.atualizado_em.split("-").reverse().join("/")}` : "Base carregada";
    els.kpiLocalizados.textContent = numFmt.format(loc);
    els.kpiPercentual.textContent = `${pct}% dos empossados`;
    els.kpiEscolas.textContent = numFmt.format(m.total_escolas || 0);
    els.kpiSres.textContent = numFmt.format(m.total_sres || 0);
    els.kpiFolha.textContent = `Ref. folha: ${formatRefMonth(m.mes_folha_mais_recente)}`;
    els.footerDataInfo.textContent = `Base: ${numFmt.format(total)} registros • Folha até ${formatRefMonth(m.mes_folha_mais_recente)}`;
  }

  function applyFilters(resetPage = true) {
    const tokens = normalizeText(state.search).split(" ").filter(Boolean);

    state.filtered = state.allRecords.filter((r) => {
      if (state.sre && r.s !== state.sre) return false;
      if (state.cidade && r.ci !== state.cidade) return false;
      if (state.area && r.a !== state.area) return false;

      if (state.status) {
        if (state.status === "MULTIPLAS") {
          if (!r.ou || r.ou.length === 0) return false;
        } else if (r.st !== state.status) {
          return false;
        }
      }

      if (tokens.length > 0) {
        for (let i = 0; i < tokens.length; i++) {
          if (!r._idx.includes(tokens[i])) return false;
        }
      }
      return true;
    });

    // Ordenação
    state.filtered.sort((a, b) => {
      switch (state.sort) {
        case "escola_asc":
          return (a.e || "ZZZ").localeCompare(b.e || "ZZZ", "pt-BR") || a.n.localeCompare(b.n, "pt-BR");
        case "sre_asc":
          return (a.s || "ZZZ").localeCompare(b.s || "ZZZ", "pt-BR") || (a.e || "ZZZ").localeCompare(b.e || "ZZZ", "pt-BR");
        case "classif_asc": {
          const ca = typeof a.cl === "number" ? a.cl : 999999;
          const cb = typeof b.cl === "number" ? b.cl : 999999;
          return ca - cb || a.n.localeCompare(b.n, "pt-BR");
        }
        case "exerc_desc":
          return b._deNum - a._deNum || a.n.localeCompare(b.n, "pt-BR");
        case "exerc_asc":
          return (a._deNum || 99999999) - (b._deNum || 99999999) || a.n.localeCompare(b.n, "pt-BR");
        case "nome_asc":
        default:
          return a.n.localeCompare(b.n, "pt-BR");
      }
    });

    if (resetPage) state.page = 1;
    syncUrlParams();
    renderView();
  }

  function renderEmptyState() {
    els.paginationNav.classList.add("hidden");
    els.resultsContainer.innerHTML = `
      <div class="empty-state">
        <h3>Nenhum registro encontrado</h3>
        <p>Tente ajustar os filtros ou buscar por parte do nome da escola, da SRE ou do servidor.</p>
      </div>
    `;
  }

  function renderServidoresView() {
    const total = state.filtered.length;
    els.pageSizeWrap.classList.remove("hidden");

    if (total === 0) {
      els.resultSummary.innerHTML = "<strong>0</strong> servidores encontrados.";
      renderEmptyState();
      return;
    }

    const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;

    const start = (state.page - 1) * state.pageSize;
    const slice = state.filtered.slice(start, start + state.pageSize);

    els.resultSummary.innerHTML = `Exibindo <strong>${numFmt.format(start + 1)}–${numFmt.format(start + slice.length)}</strong> de <strong>${numFmt.format(total)}</strong> servidores encontrados`;

    const rowsHtml = slice.map((r) => {
      const escolaHtml = r.e
        ? `<span class="school-name">${escapeHtml(r.e)}</span>` +
          (r.ou && r.ou.length
            ? `<span class="school-extra" title="${escapeHtml(r.ou.join(" | "))}">+${r.ou.length} outra${r.ou.length > 1 ? "s" : ""} unidade${r.ou.length > 1 ? "s" : ""}</span>`
            : "")
        : `<span class="school-missing">Ainda não localizada na folha</span>`;

      const cityHtml = r.ci ? `<span class="city-name">${escapeHtml(r.ci)}</span>` : "";

      return `
        <tr data-id="${r._id}" tabindex="0" role="button" aria-label="Ver detalhes de ${escapeHtml(r.n)}">
          <td>
            <span class="person-name">${escapeHtml(r.n)}</span>
            <div class="person-sub">
              ${r.cl ? `<span class="chip chip-rank">${escapeHtml(r.cl)}º</span>` : ""}
              <span class="chip">${escapeHtml(r.a || r.c)}</span>
              ${r.ch ? `<span class="chip">${escapeHtml(r.ch)}h</span>` : ""}
            </div>
          </td>
          <td>${escolaHtml}</td>
          <td>
            <span class="sre-name">${escapeHtml(r.s || "—")}</span>
            ${cityHtml}
          </td>
          <td class="dates-col">
            <div><span>Posse:</span> ${escapeHtml(r.dp || "—")}</div>
            <div><span>Exerc.:</span> ${escapeHtml(r.de || "—")}</div>
            ${r.dx ? `<div><span>Exon.:</span> ${escapeHtml(r.dx)}</div>` : ""}
          </td>
          <td>${renderStatusBadge(r.st)}</td>
        </tr>
      `;
    }).join("");

    els.resultsContainer.innerHTML = `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Servidor / Disciplina</th>
              <th>Escola de Exercício</th>
              <th>SRE / Cidade</th>
              <th>Datas</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    els.paginationNav.classList.toggle("hidden", totalPages <= 1);
    els.pageIndicator.textContent = `Página ${state.page} de ${totalPages}`;
    els.prevPageBtn.disabled = state.page <= 1;
    els.nextPageBtn.disabled = state.page >= totalPages;
  }

  function renderEscolasView() {
    const total = state.filtered.length;
    els.pageSizeWrap.classList.remove("hidden");

    if (total === 0) {
      els.resultSummary.innerHTML = "<strong>0</strong> escolas encontradas.";
      renderEmptyState();
      return;
    }

    const groupsMap = new Map();
    state.filtered.forEach((r) => {
      const schoolKey = r.e ? `${r.e}|||${r.s}` : `AGUARDANDO FOLHA|||${r.s}`;
      if (!groupsMap.has(schoolKey)) {
        groupsMap.set(schoolKey, {
          escola: r.e || "Aguardando localização na folha",
          isMissing: !r.e,
          sre: r.s,
          cidade: r.ci,
          membros: [],
          areas: new Set(),
        });
      }
      const g = groupsMap.get(schoolKey);
      g.membros.push(r);
      if (r.a) g.areas.add(r.a);
      if (!g.cidade && r.ci) g.cidade = r.ci;
    });

    const groups = Array.from(groupsMap.values()).sort((a, b) => {
      if (a.isMissing !== b.isMissing) return a.isMissing ? 1 : -1;
      return b.membros.length - a.membros.length || a.escola.localeCompare(b.escola, "pt-BR");
    });

    const totalPages = Math.max(1, Math.ceil(groups.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;

    const start = (state.page - 1) * state.pageSize;
    const slice = groups.slice(start, start + state.pageSize);

    els.resultSummary.innerHTML = `Exibindo <strong>${numFmt.format(slice.length)}</strong> de <strong>${numFmt.format(groups.length)}</strong> unidades (${numFmt.format(total)} servidores)`;

    const cardsHtml = slice.map((g) => {
      const chips = Array.from(g.areas)
        .slice(0, 5)
        .map((ar) => `<span class="chip">${escapeHtml(ar)}</span>`)
        .join("");

      const membersHtml = g.membros.map((m) => `
        <li class="member-item" data-id="${m._id}" tabindex="0" role="button">
          <div>
            <strong>${escapeHtml(m.n)}</strong><br />
            <small>${escapeHtml(m.a)} ${m.de ? `• Exerc.: ${escapeHtml(m.de)}` : ""}</small>
          </div>
          ${renderStatusBadge(m.st)}
        </li>
      `).join("");

      return `
        <article class="group-card">
          <div class="group-card-head">
            <div>
              <h3 class="group-title">${escapeHtml(g.escola)}</h3>
              <div class="group-sub">SRE ${escapeHtml(g.sre || "—")}${g.cidade ? ` • ${escapeHtml(g.cidade)}` : ""}</div>
            </div>
            <span class="count-pill">${g.membros.length} servidor${g.membros.length > 1 ? "es" : ""}</span>
          </div>
          <div class="group-chips">${chips}</div>
          <ul class="member-list">${membersHtml}</ul>
        </article>
      `;
    }).join("");

    els.resultsContainer.innerHTML = `<div class="group-grid">${cardsHtml}</div>`;
    els.paginationNav.classList.toggle("hidden", totalPages <= 1);
    els.pageIndicator.textContent = `Página ${state.page} de ${totalPages}`;
    els.prevPageBtn.disabled = state.page <= 1;
    els.nextPageBtn.disabled = state.page >= totalPages;
  }

  function renderSresView() {
    const total = state.filtered.length;
    els.pageSizeWrap.classList.add("hidden");
    els.paginationNav.classList.add("hidden");

    if (total === 0) {
      els.resultSummary.innerHTML = "<strong>0</strong> SREs encontradas.";
      renderEmptyState();
      return;
    }

    const map = new Map();
    state.filtered.forEach((r) => {
      const key = r.s || "NÃO INFORMADA";
      if (!map.has(key)) {
        map.set(key, { sre: key, total: 0, localizados: 0, exonerados: 0, escolas: new Set() });
      }
      const g = map.get(key);
      g.total += 1;
      if (r.e) {
        g.localizados += 1;
        g.escolas.add(r.e);
      }
      if (r.st === "EXONERADO") g.exonerados += 1;
    });

    const list = Array.from(map.values()).sort((a, b) => b.total - a.total || a.sre.localeCompare(b.sre, "pt-BR"));
    els.resultSummary.innerHTML = `<strong>${numFmt.format(list.length)}</strong> SREs com <strong>${numFmt.format(total)}</strong> servidores nos filtros atuais`;

    const cardsHtml = list.map((g) => `
      <article class="group-card">
        <div class="group-card-head">
          <div>
            <h3 class="group-title">SRE ${escapeHtml(g.sre)}</h3>
            <div class="group-sub">${numFmt.format(g.escolas.size)} unidade${g.escolas.size !== 1 ? "s" : ""} distinta${g.escolas.size !== 1 ? "s" : ""}</div>
          </div>
          <span class="count-pill">${numFmt.format(g.total)} posses</span>
        </div>
        <div class="sre-stats-row">
          <span>Localizados: <strong>${numFmt.format(g.localizados)}</strong></span>
          <span>Pendentes: <strong>${numFmt.format(g.total - g.localizados)}</strong></span>
          ${g.exonerados ? `<span>Exonerados: <strong>${numFmt.format(g.exonerados)}</strong></span>` : ""}
        </div>
        <div>
          <button type="button" class="btn btn-outline filter-sre-btn" data-sre="${escapeHtml(g.sre)}">
            Ver servidores desta SRE
          </button>
        </div>
      </article>
    `).join("");

    els.resultsContainer.innerHTML = `<div class="group-grid">${cardsHtml}</div>`;
  }

  function renderView() {
    if (state.view === "escolas") {
      renderEscolasView();
    } else if (state.view === "sres") {
      renderSresView();
    } else {
      renderServidoresView();
    }
  }

  function openModal(recordId) {
    const r = state.allRecords[recordId];
    if (!r) return;

    els.modalKicker.textContent = `${r.c || "Servidor SEE-MG"} • ${r.a || ""}`;
    els.modalTitle.textContent = r.n;

    const outrasHtml = r.ou && r.ou.length
      ? `<div class="detail-item full">
           <span>Outras unidades registradas na folha</span>
           <strong>${escapeHtml(r.ou.join("  •  "))}</strong>
         </div>`
      : "";

    els.modalBody.innerHTML = `
      <div class="detail-grid">
        <div class="detail-item full">
          <span>Escola / Unidade de Exercício</span>
          <strong>${escapeHtml(r.e || "Ainda não localizada na folha de pagamento")}</strong>
        </div>
        ${outrasHtml}
        <div class="detail-item">
          <span>SRE (Lote de Vaga)</span>
          <strong>${escapeHtml(r.s || "—")}</strong>
        </div>
        <div class="detail-item">
          <span>Cidade / Município</span>
          <strong>${escapeHtml(r.ci || "Não informado na base atual")}</strong>
        </div>
        <div class="detail-item">
          <span>Área / Disciplina</span>
          <strong>${escapeHtml(r.a || "—")}</strong>
        </div>
        <div class="detail-item">
          <span>Classificação no Lote</span>
          <strong>${r.cl ? `${escapeHtml(r.cl)}º lugar` : "—"}</strong>
        </div>
        <div class="detail-item">
          <span>Data da Nomeação</span>
          <strong>${escapeHtml(r.dn || "—")}</strong>
        </div>
        <div class="detail-item">
          <span>Data da Posse</span>
          <strong>${escapeHtml(r.dp || "—")}</strong>
        </div>
        <div class="detail-item">
          <span>Data do Exercício</span>
          <strong>${escapeHtml(r.de || "—")}</strong>
        </div>
        <div class="detail-item">
          <span>Situação / Carga Horária</span>
          <strong>${r.st === "EXONERADO" ? `Exonerado (${escapeHtml(r.dx)})` : r.st === "LOCALIZADO" ? "Ativo na folha" : "Aguardando folha"}${r.ch ? ` • ${escapeHtml(r.ch)}h` : ""}</strong>
        </div>
        <div class="detail-item full">
          <span>Mês de referência da folha (Dados Abertos MG)</span>
          <strong>${formatRefMonth(r.mf)}</strong>
        </div>
      </div>
    `;

    const schoolBtn = r.e
      ? `<button type="button" class="btn btn-primary" id="modalFilterSchoolBtn">Ver todos desta escola</button>`
      : "";
    const sreBtn = r.s
      ? `<button type="button" class="btn btn-outline" id="modalFilterSreBtn">Ver todos da SRE ${escapeHtml(r.s)}</button>`
      : "";

    els.modalFooter.innerHTML = `${sreBtn}${schoolBtn}<button type="button" class="btn btn-ghost" id="modalCloseFooterBtn">Fechar</button>`;

    const btnSchool = document.getElementById("modalFilterSchoolBtn");
    if (btnSchool) {
      btnSchool.addEventListener("click", () => {
        closeModal();
        state.search = r.e;
        state.sre = r.s || "";
        state.view = "servidores";
        els.searchInput.value = state.search;
        els.sreFilter.value = state.sre;
        els.clearSearchBtn.classList.remove("hidden");
        setActiveTab("servidores");
        applyFilters(true);
      });
    }

    const btnSre = document.getElementById("modalFilterSreBtn");
    if (btnSre) {
      btnSre.addEventListener("click", () => {
        closeModal();
        state.search = "";
        state.sre = r.s;
        state.view = "servidores";
        els.searchInput.value = "";
        els.sreFilter.value = r.s;
        els.clearSearchBtn.classList.add("hidden");
        setActiveTab("servidores");
        applyFilters(true);
      });
    }

    document.getElementById("modalCloseFooterBtn").addEventListener("click", closeModal);
    els.detailModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    els.detailModal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function setActiveTab(viewName) {
    state.view = viewName;
    document.querySelectorAll(".tab-btn").forEach((b) => {
      const isAct = b.dataset.view === viewName;
      b.classList.toggle("active", isAct);
      b.setAttribute("aria-selected", String(isAct));
    });
  }

  function exportFilteredCsv() {
    if (!state.filtered.length) {
      showToast("Não há registros filtrados para exportar.");
      return;
    }

    const headers = [
      "Nome", "Carreira", "Area de Conhecimento", "SRE", "Cidade",
      "Classificacao", "Data Nomeacao", "Data Posse", "Data Exercicio",
      "Data Exoneracao", "Escola Exercicio", "Outras Unidades",
      "Carga Horaria", "Mes Referencia Folha", "Situacao"
    ];

    const csvEscape = (v) => {
      const s = String(v ?? "");
      return `"${s.replace(/"/g, '""')}"`;
    };

    const lines = [headers.map(csvEscape).join(";")];
    state.filtered.forEach((r) => {
      lines.push([
        r.n, r.c, r.a, r.s, r.ci, r.cl, r.dn, r.dp, r.de, r.dx,
        r.e, (r.ou || []).join(" | "), r.ch, r.mf, r.st
      ].map(csvEscape).join(";"));
    });

    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `consulta-posses-seemg-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exportados ${numFmt.format(state.filtered.length)} registros em CSV.`);
  }

  function bindEvents() {
    // Menu mobile
    els.menuToggle.addEventListener("click", () => {
      const open = els.mainNav.classList.toggle("open");
      els.menuToggle.setAttribute("aria-expanded", String(open));
    });

    // Busca com debounce suave
    let debounceTimer = null;
    els.searchInput.addEventListener("input", (e) => {
      state.search = e.target.value;
      els.clearSearchBtn.classList.toggle("hidden", !state.search);
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => applyFilters(true), 120);
    });

    els.clearSearchBtn.addEventListener("click", () => {
      state.search = "";
      els.searchInput.value = "";
      els.clearSearchBtn.classList.add("hidden");
      els.searchInput.focus();
      applyFilters(true);
    });

    els.sreFilter.addEventListener("change", (e) => {
      state.sre = e.target.value;
      applyFilters(true);
    });

    els.cidadeFilter.addEventListener("change", (e) => {
      state.cidade = e.target.value;
      applyFilters(true);
    });

    els.areaFilter.addEventListener("change", (e) => {
      state.area = e.target.value;
      applyFilters(true);
    });

    els.statusFilter.addEventListener("change", (e) => {
      state.status = e.target.value;
      applyFilters(true);
    });

    els.sortSelect.addEventListener("change", (e) => {
      state.sort = e.target.value;
      applyFilters(false);
    });

    els.pageSizeSelect.addEventListener("change", (e) => {
      state.pageSize = parseInt(e.target.value, 10) || 25;
      state.page = 1;
      renderView();
    });

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        setActiveTab(btn.dataset.view);
        state.page = 1;
        syncUrlParams();
        renderView();
      });
    });

    els.prevPageBtn.addEventListener("click", () => {
      if (state.page > 1) {
        state.page -= 1;
        renderView();
        window.scrollTo({ top: els.resultsContainer.offsetTop - 90, behavior: "smooth" });
      }
    });

    els.nextPageBtn.addEventListener("click", () => {
      state.page += 1;
      renderView();
      window.scrollTo({ top: els.resultsContainer.offsetTop - 90, behavior: "smooth" });
    });

    els.resetBtn.addEventListener("click", () => {
      state.search = "";
      state.sre = "";
      state.cidade = "";
      state.area = "";
      state.status = "";
      state.sort = "nome_asc";
      els.searchInput.value = "";
      els.clearSearchBtn.classList.add("hidden");
      els.sreFilter.value = "";
      els.cidadeFilter.value = "";
      els.areaFilter.value = "";
      els.statusFilter.value = "";
      els.sortSelect.value = "nome_asc";
      applyFilters(true);
    });

    els.exportBtn.addEventListener("click", exportFilteredCsv);

    els.shareBtn.addEventListener("click", async () => {
      syncUrlParams();
      const url = window.location.href;
      try {
        await navigator.clipboard.writeText(url);
        showToast("Link da consulta copiado para a área de transferência!");
      } catch (_) {
        showToast("Copie o endereço diretamente da barra do navegador.");
      }
    });

    // Delegação de clique nos resultados (tabela, cards de escola e botões de SRE)
    els.resultsContainer.addEventListener("click", (e) => {
      const sreBtn = e.target.closest(".filter-sre-btn");
      if (sreBtn) {
        state.sre = sreBtn.dataset.sre;
        els.sreFilter.value = state.sre;
        setActiveTab("servidores");
        applyFilters(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      const row = e.target.closest("[data-id]");
      if (row) {
        openModal(Number(row.dataset.id));
      }
    });

    els.resultsContainer.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const row = e.target.closest("[data-id]");
        if (row) {
          e.preventDefault();
          openModal(Number(row.dataset.id));
        }
      }
    });

    // Modal close
    els.closeModalBtn.addEventListener("click", closeModal);
    els.detailModal.addEventListener("click", (e) => {
      if (e.target === els.detailModal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !els.detailModal.classList.contains("hidden")) {
        closeModal();
      }
    });
  }

  async function init() {
    readUrlParams();
    bindEvents();

    try {
      const resp = await fetch("data/dados.json", { cache: "no-cache" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();

      state.meta = json.meta || {};
      state.allRecords = (json.registros || []).map((r, idx) => {
        const outrasText = Array.isArray(r.ou) ? r.ou.join(" ") : "";
        return {
          ...r,
          _id: idx,
          _deNum: parseBrDate(r.de),
          _idx: normalizeText(`${r.n} ${r.s} ${r.ci} ${r.e} ${outrasText} ${r.a} ${r.c}`),
        };
      });

      renderKpis();
      populateFilters();
      applyFilters(true);
    } catch (err) {
      console.error("Erro ao carregar data/dados.json:", err);
      els.resultSummary.textContent = "Falha ao carregar os dados.";
      els.resultsContainer.innerHTML = `
        <div class="empty-state">
          <h3>Não foi possível carregar <code>data/dados.json</code></h3>
          <p>Se você abriu o arquivo <code>index.html</code> direto do computador (<code>file://</code>), rode um servidor local (ex.: <code>python -m http.server</code>) ou publique no GitHub Pages.</p>
        </div>
      `;
    }
  }

  init();
})();
