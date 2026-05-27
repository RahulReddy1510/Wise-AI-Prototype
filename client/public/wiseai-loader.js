import { WiseAI } from "/wiseai-sdk/wiseai-sdk.browser.js";

window.WiseAI = WiseAI;
document.documentElement.dataset.wiseaiSdk = "ready";
window.dispatchEvent(new Event("wiseai-sdk-ready"));
