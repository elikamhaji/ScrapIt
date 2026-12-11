const karats = [
    { label: "10k", purity: 0.41 },
    { label: "14k", purity: 0.575 },
    { label: "18k", purity: 0.735 },
    { label: "87%", purity: 0.87 },
    { label: "88%", purity: 0.88 },
    { label: "90%", purity: 0.90 },
    { label: "91%", purity: 0.91 },
    { label: "92%", purity: 0.92 },
    { label: "93%", purity: 0.93 },
    { label: "95%", purity: 0.95 },
    { label: "99%", purity: 0.99 }
];

document.getElementById("fetchBtn").addEventListener("click", fetchPrice);
document.getElementById("shareBtn").addEventListener("click", shareImage);

document.getElementById("goldPrice").addEventListener("input", updateList);
document.getElementById("discount").addEventListener("input", updateList);

/* ================= PANAMA TIMESTAMP ================= */

function getFormattedTimestamp() {
    const now = new Date();

    const formatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: "America/Panama",
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
        hour: "numeric",
        minute: "2-digit",
        hour12: true
    });

    const parts = formatter.formatToParts(now);

    const day = parts.find(p => p.type === "day").value;
    const month = parts.find(p => p.type === "month").value;
    const year = parts.find(p => p.type === "year").value;
    const hour = parts.find(p => p.type === "hour").value;
    const minute = parts.find(p => p.type === "minute").value;
    const period = parts.find(p => p.type === "dayPeriod").value.toUpperCase();

    return `${day}/${month}/${year}   ${hour}:${minute} ${period}`;
}

/* ================= FETCH GOLD PRICE ================= */

const quoteMaxAge = 5 * 60 * 1000;
function freshQuoteTime(value) {
  const stamp = Date.parse(value);
  return Number.isFinite(stamp) && Date.now() - stamp <= quoteMaxAge && stamp <= Date.now() + 60_000;
}
async function readGoldApiQuote() {
  const result = await fetch('https://api.gold-api.com/price/XAU', {
    cache:'no-store', signal:AbortSignal.timeout(5000)
  });
  if (!result.ok) throw new Error('Cotización no disponible');
  const quote = await result.json();
  if (quote.symbol !== 'XAU' || !Number.isFinite(quote.price) || quote.price <= 0 ||
      (quote.currency && quote.currency !== 'USD') ||
      !freshQuoteTime(quote.updatedAt)) throw new Error('Cotización inválida o antigua');
  return {price:quote.price, updatedAt:quote.updatedAt, source:'Gold API'};
}
async function readXausQuote() {
  const result = await fetch('https://xaus.com/api/v1/spot?compact=1', {
    signal:AbortSignal.timeout(7000)
  });
  if (!result.ok) throw new Error('Cotización alternativa no disponible');
  const quote = await result.json();
  const stamp = quote.data_state?.as_of;
  if (quote.data_state?.status !== 'fresh' || !freshQuoteTime(stamp) ||
      !freshQuoteTime(quote.updated_at) || quote.stale === true ||
      quote.xau?.currency !== 'USD' || quote.xau?.unit !== 'troy_oz' ||
      !Number.isFinite(quote.spot_usd_oz) || quote.spot_usd_oz <= 0)
    throw new Error('Cotización alternativa inválida o antigua');
  return {price:quote.spot_usd_oz, updatedAt:stamp, source:'XAUS (respaldo)'};
}
let quoteRequest = 0;
const priceInput = document.getElementById("goldPrice");
const fetchButton = document.getElementById("fetchBtn");
const quoteStatus = document.createElement("div");
quoteStatus.setAttribute("role", "status");
quoteStatus.style.cssText = "margin-top:10px;font-size:13px;color:#c9c9c9";
document.querySelector(".btn-row").after(quoteStatus);
priceInput.addEventListener("input", () => {
    ++quoteRequest; fetchButton.disabled = false;
    quoteStatus.textContent = "Precio manual";
});
async function fetchPrice() {
    const request = ++quoteRequest;
    fetchButton.disabled = true;
    quoteStatus.textContent = "Consultando precio…";
    try {
        let quote;
        try { quote = await readGoldApiQuote(); }
        catch {
            if (request !== quoteRequest) return;
            quoteStatus.textContent = "Consultando respaldo XAUS…";
            quote = await readXausQuote();
        }
        if (request !== quoteRequest) return;
        priceInput.value = quote.price.toFixed(2);
        updateList();
        document.getElementById("timeStamp").innerText = getFormattedTimestamp();
        quoteStatus.textContent = "XAU/USD · " + quote.source;
    } catch {
        if (request === quoteRequest) quoteStatus.textContent = "Sin cotización nueva. Use el precio manual o vuelva a intentar.";
    } finally {
        if (request === quoteRequest) fetchButton.disabled = false;
    }
}

/* ================= PRICE CALCULATION ================= */

function updateList() {
    const oz = parseFloat(document.getElementById("goldPrice").value);
    const discount = parseFloat(document.getElementById("discount").value);
    const list = document.getElementById("priceList");
    const refDisplay = document.getElementById("refDisplay");

    if (!oz || !discount) return;

    list.innerHTML = "";

    const gramBase = oz / 31.1035;
    const pct = discount / 100;

    karats.forEach(k => {
        const perGram = (gramBase * k.purity * pct).toFixed(2);
        const row = document.createElement("div");
        row.className = "row";
        row.innerHTML = `<span>${k.label}</span><span>$${perGram}</span>`;
        list.appendChild(row);
    });

    /* ===== DECIMAL-SAFE REF LOGIC ===== */

    const ozPart = Math.floor(oz);
    const discountPart = (discount - 30).toString();

    const refCode = `Ref#9${ozPart}${discountPart}`;
    refDisplay.innerText = refCode;
}

/* ================= QUICK % BUTTONS ================= */

document.querySelectorAll(".disc-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        document.getElementById("discount").value = btn.dataset.val;
        updateList();
    });
});

/* ================= SHARE IMAGE ================= */

async function shareImage() {
    const card = document.getElementById("priceCard");
    const canvas = await html2canvas(card, { scale: 3 });

    canvas.toBlob(blob => {
        if (!blob) return;

        const file = new File([blob], "gold-prices.png", { type: "image/png" });

        if (/Android|iPhone|iPad/i.test(navigator.userAgent)) {
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                navigator.share({ files: [file] });
                return;
            }
        }

        const link = document.createElement("a");
        link.href = canvas.toDataURL("image/png");
        link.download = "gold-prices.png";
        link.click();
    });
}

/* ================= AUTO FETCH ON LOAD ================= */

fetchPrice();
