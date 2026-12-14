const api = globalThis.browser ?? globalThis.chrome;
const params = new URLSearchParams(location.search);
const tabId = Number(params.get("tabId"));

document.querySelector("#title").textContent = params.get("title") || "Clasps";
document.querySelector("#message").textContent = params.get("message") || "This page cannot be used.";

if (Number.isInteger(tabId)) {
  api.action.setPopup({ tabId, popup: "" });
}

const main = document.querySelector("main");
setTimeout(() => {
  main.classList.add("fade-out");
  main.addEventListener("animationend", () => window.close(), { once: true });
  setTimeout(() => window.close(), 280);
}, 2600);
