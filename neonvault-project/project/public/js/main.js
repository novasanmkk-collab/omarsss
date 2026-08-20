/* main.js — client order flow */

document.addEventListener("DOMContentLoaded", () => {
  initI18n("ar");

  const form = document.getElementById("order-form");
  const errorEl = document.getElementById("form-error");
  const submitBtn = document.getElementById("submit-btn");
  const packageChips = Array.from(document.querySelectorAll(".package-chip"));
  const radios = Array.from(document.querySelectorAll('input[name="package"]'));

  let pollTimer = null;
  let currentOrderId = null;
  let lastApproved = null; // null = no result yet, true/false once decided

  radios.forEach((r) => {
    r.addEventListener("change", () => {
      packageChips.forEach((c) => c.classList.toggle("selected", c.querySelector("input").checked));
    });
  });

  function showScreen(id) {
    ["screen-order", "screen-wait", "screen-result"].forEach((s) => {
      const el = document.getElementById(s);
      if (s === id) {
        el.hidden = false;
        el.classList.remove("screen-enter");
        // restart the entrance animation
        void el.offsetWidth;
        el.classList.add("screen-enter");
      } else {
        el.hidden = true;
      }
    });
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

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function startPolling(id) {
    stopPolling();
    pollTimer = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${id}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === "approved") {
          stopPolling();
          showResult(true, data.account);
        } else if (data.status === "rejected") {
          stopPolling();
          showResult(false, null);
        }
      } catch (err) {
        // transient network hiccup — keep polling silently
      }
    }, 2500);
  }

  function showResult(approved, account) {
    lastApproved = approved;
    const icon = document.getElementById("result-icon");
    const title = document.getElementById("result-title");
    const sub = document.getElementById("result-sub");
    const accCard = document.getElementById("account-card");
    const copyBtn = document.getElementById("copy-btn");

    if (approved) {
      icon.textContent = "✅";
      icon.classList.remove("rejected");
      title.textContent = t("approved_title");
      sub.textContent = t("approved_sub");
      const [user, ...passParts] = (account || "").split(":");
      document.getElementById("acc-username").textContent = user || "—";
      document.getElementById("acc-password").textContent = passParts.join(":") || "—";
      accCard.hidden = false;
      copyBtn.hidden = false;
    } else {
      icon.textContent = "❌";
      icon.classList.add("rejected");
      title.textContent = t("rejected_title");
      sub.textContent = t("rejected_sub");
      accCard.hidden = true;
      copyBtn.hidden = true;
    }

    if (window.starfieldWarp) window.starfieldWarp(420);
    showScreen("screen-result");
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorEl.textContent = "";

    const orderNumber = document.getElementById("order-number").value.trim();
    const contact = document.getElementById("contact").value.trim();
    const pkgInput = document.querySelector('input[name="package"]:checked');

    if (!orderNumber || !contact) {
      errorEl.textContent = t("err_fill_fields");
      return;
    }
    if (!pkgInput) {
      errorEl.textContent = t("err_select_package");
      return;
    }

    submitBtn.disabled = true;
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, package: pkgInput.value, contact }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "request_failed");

      currentOrderId = data.id;
      document.getElementById("wait-order-number").textContent = orderNumber;
      if (window.starfieldWarp) window.starfieldWarp(320);
      showScreen("screen-wait");
      startPolling(currentOrderId);
    } catch (err) {
      errorEl.textContent = t("err_generic");
    } finally {
      submitBtn.disabled = false;
    }
  });

  document.getElementById("copy-btn").addEventListener("click", async () => {
    const u = document.getElementById("acc-username").textContent;
    const p = document.getElementById("acc-password").textContent;
    const text = `${t("account_username")}: ${u}\n${t("account_password")}: ${p}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch (err) {
      /* clipboard unavailable — still confirm intent to the user */
    }
    showToast(t("copied_toast"));
  });

  document.getElementById("new-order-btn").addEventListener("click", () => {
    form.reset();
    packageChips.forEach((c) => c.classList.remove("selected"));
    currentOrderId = null;
    lastApproved = null;
    errorEl.textContent = "";
    showScreen("screen-order");
  });

  document.addEventListener("langchange", () => {
    errorEl.textContent = "";
    if (lastApproved !== null) {
      document.getElementById("result-title").textContent = t(lastApproved ? "approved_title" : "rejected_title");
      document.getElementById("result-sub").textContent = t(lastApproved ? "approved_sub" : "rejected_sub");
    }
  });
});
