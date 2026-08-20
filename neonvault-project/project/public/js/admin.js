/* admin.js — admin panel: login is verified server-side only (POST /api/admin/login).
 * Every board action carries the session token issued by the server; nothing
 * here can be flipped from devtools to unlock the board or approve an order —
 * the server rejects any request without a valid token.
 */

document.addEventListener("DOMContentLoaded", () => {
  initI18n("ar");

  const TOKEN_KEY = "nv_admin_token";
  const POLL_MS = 3000;
  const PKG_KEYS = ["100", "200", "300", "1000"];

  const screenLogin = document.getElementById("screen-login");
  const screenBoard = document.getElementById("screen-board");
  const logoutBtn = document.getElementById("logout-btn");
  const loginForm = document.getElementById("login-form");
  const loginError = document.getElementById("login-error");
  const loginBtn = document.getElementById("login-btn");
  const cardTpl = document.getElementById("order-card-tpl");

  let pollTimer = null;
  let lastBoardData = null;

  const getToken = () => localStorage.getItem(TOKEN_KEY);
  const setToken = (tok) => localStorage.setItem(TOKEN_KEY, tok);
  const clearToken = () => localStorage.removeItem(TOKEN_KEY);

  async function apiFetch(path, opts = {}) {
    const token = getToken();
    const headers = Object.assign(
      {},
      opts.headers,
      token ? { Authorization: `Bearer ${token}` } : {}
    );
    return fetch(path, Object.assign({}, opts, { headers }));
  }

  function showToast(msg) {
    const host = document.getElementById("toast-host");
    host.innerHTML = "";
    const el = document.createElement("div");
    el.className = "toast-inner";
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 2800);
  }

  function showLoginScreen() {
    screenLogin.hidden = false;
    screenBoard.hidden = true;
    logoutBtn.hidden = true;
    lastBoardData = null;
  }

  function showBoardScreen() {
    screenLogin.hidden = true;
    screenBoard.hidden = false;
    logoutBtn.hidden = false;
  }

  function stopBoardPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startBoardPolling() {
    stopBoardPolling();
    pollTimer = setInterval(refreshBoard, POLL_MS);
  }

  function handleUnauthorized() {
    clearToken();
    stopBoardPolling();
    showLoginScreen();
  }

  function formatTime(ts) {
    const lang = document.documentElement.lang || "ar";
    try {
      return new Date(ts).toLocaleTimeString(lang === "ar" ? "ar" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (e) {
      return "";
    }
  }

  function buildOrderCard(order) {
    const node = cardTpl.content.firstElementChild.cloneNode(true);
    node.querySelector(".order-no").textContent = "#" + order.orderNumber;
    node.querySelector(".time").textContent = formatTime(order.createdAt);
    node.querySelector(".contact").textContent = order.contact;

    const badgeRow = node.querySelector(".pkg-badge-row");
    badgeRow.style.cssText = "display:flex; gap:6px; flex-wrap:wrap; margin-bottom:12px";

    const pkgBadge = document.createElement("span");
    pkgBadge.className = "badge";
    pkgBadge.style.cssText = "background:rgba(41,245,255,.12); color:var(--neon-cyan)";
    pkgBadge.textContent = t("pkg_" + order.packageKey);
    badgeRow.appendChild(pkgBadge);

    if (order.status === "approved" || order.status === "rejected") {
      const statusBadge = document.createElement("span");
      statusBadge.className = "badge " + order.status;
      statusBadge.textContent = t(order.status === "approved" ? "col_approved" : "col_rejected");
      badgeRow.appendChild(statusBadge);
      node.classList.add("decided");
    }

    const actions = node.querySelector(".actions");
    if (order.status === "pending") {
      actions.className = "actions btn-row";
      const acceptBtn = document.createElement("button");
      acceptBtn.className = "btn btn-accept";
      acceptBtn.style.padding = "10px 14px";
      acceptBtn.style.fontSize = "0.72rem";
      acceptBtn.dataset.action = "accept";
      acceptBtn.dataset.id = order.id;
      acceptBtn.textContent = t("accept_btn");

      const rejectBtn = document.createElement("button");
      rejectBtn.className = "btn btn-reject";
      rejectBtn.style.padding = "10px 14px";
      rejectBtn.style.fontSize = "0.72rem";
      rejectBtn.dataset.action = "reject";
      rejectBtn.dataset.id = order.id;
      rejectBtn.textContent = t("reject_btn");

      actions.appendChild(acceptBtn);
      actions.appendChild(rejectBtn);
    }

    return node;
  }

  function renderBoard(data) {
    lastBoardData = data;

    const stockStrip = document.getElementById("stock-strip");
    stockStrip.innerHTML = "";
    PKG_KEYS.forEach((key) => {
      const pill = document.createElement("span");
      pill.className = "stat-pill";
      pill.innerHTML = `<b>${data.stock[key] ?? 0}</b> ${t("pkg_" + key)}`;
      stockStrip.appendChild(pill);
    });

    const groups = { pending: [], approved: [], rejected: [] };
    data.orders.forEach((o) => {
      if (groups[o.status]) groups[o.status].push(o);
    });

    ["pending", "approved", "rejected"].forEach((status) => {
      const col = document.getElementById(`col-${status}`);
      const countEl = document.getElementById(`count-${status}`);
      col.innerHTML = "";
      countEl.textContent = groups[status].length;
      if (groups[status].length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-note";
        empty.textContent = t("no_orders");
        col.appendChild(empty);
      } else {
        groups[status].forEach((o) => col.appendChild(buildOrderCard(o)));
      }
    });
  }

  async function refreshBoard() {
    try {
      const res = await apiFetch("/api/admin/orders");
      if (res.status === 401) return handleUnauthorized();
      if (!res.ok) return;
      const data = await res.json();
      renderBoard(data);
    } catch (err) {
      // transient network hiccup — next poll will retry
    }
  }

  function enterBoard() {
    showBoardScreen();
    refreshBoard();
    startBoardPolling();
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.textContent = "";
    const password = document.getElementById("admin-password").value;
    loginBtn.disabled = true;
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        loginError.textContent = t("err_wrong_password");
        return;
      }
      setToken(data.token);
      loginForm.reset();
      if (window.starfieldWarp) window.starfieldWarp(300);
      enterBoard();
    } catch (err) {
      loginError.textContent = t("connection_error_toast");
    } finally {
      loginBtn.disabled = false;
    }
  });

  logoutBtn.addEventListener("click", async () => {
    try {
      await apiFetch("/api/admin/logout", { method: "POST" });
    } catch (err) {
      /* ignore — clearing local token is enough */
    }
    clearToken();
    stopBoardPolling();
    showLoginScreen();
  });

  screenBoard.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const { id, action } = btn.dataset;
    btn.disabled = true;
    try {
      const res = await apiFetch(`/api/admin/orders/${id}/${action}`, { method: "POST" });
      if (res.status === 401) return handleUnauthorized();
      const data = await res.json();
      if (res.ok) {
        showToast(t(action === "accept" ? "accepted_toast" : "rejected_toast"));
        if (window.starfieldWarp) window.starfieldWarp(360);
      } else if (data.error === "out_of_stock") {
        showToast(t("out_of_stock_toast"));
      } else if (data.error === "already_decided") {
        showToast(t("already_decided_toast"));
      } else {
        showToast(t("connection_error_toast"));
      }
    } catch (err) {
      showToast(t("connection_error_toast"));
    }
    refreshBoard();
  });

  document.addEventListener("langchange", () => {
    if (lastBoardData) renderBoard(lastBoardData);
  });

  if (getToken()) {
    enterBoard();
  } else {
    showLoginScreen();
  }
});
