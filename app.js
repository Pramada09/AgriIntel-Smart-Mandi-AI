
const $ = (id) => document.getElementById(id);

const weatherCodes = {
  0:["\u2600\uFE0F","Clear sky"], 1:["\uD83C\uDF24\uFE0F","Mainly clear"],
  2:["\u26C5","Partly cloudy"], 3:["\u2601\uFE0F","Overcast"],
  45:["\uD83C\uDF2B\uFE0F","Fog"], 48:["\uD83C\uDF2B\uFE0F","Depositing rime fog"],
  51:["\uD83C\uDF26\uFE0F","Light drizzle"], 53:["\uD83C\uDF26\uFE0F","Drizzle"],
  55:["\uD83C\uDF27\uFE0F","Dense drizzle"], 61:["\uD83C\uDF26\uFE0F","Light rain"],
  63:["\uD83C\uDF27\uFE0F","Rain"], 65:["\uD83C\uDF27\uFE0F","Heavy rain"],
  71:["\uD83C\uDF28\uFE0F","Light snow"], 80:["\uD83C\uDF26\uFE0F","Rain showers"],
  81:["\uD83C\uDF27\uFE0F","Rain showers"], 82:["\u26C8\uFE0F","Heavy showers"],
  95:["\u26C8\uFE0F","Thunderstorm"]
};

$("today").textContent = new Date().toLocaleDateString(
  "en-IN",
  {day:"2-digit",month:"short",year:"numeric"}
);

function toast(message) {
  const t = $("toast");
  t.textContent = message;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2800);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&":"&amp;",
    "<":"&lt;",
    ">":"&gt;",
    '"':"&quot;",
    "'":"&#39;"
  }[c]));
}


// ---------------- WEATHER ----------------

async function geocode(city) {
  const url =
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;

  const r = await fetch(url);
  if (!r.ok) throw new Error("Location lookup failed");

  const d = await r.json();

  if (!d.results?.length) {
    throw new Error("City not found. Try another city.");
  }

  return d.results[0];
}

async function loadWeather() {
  const city = $("city").value.trim();

  if (!city) {
    toast("Enter a city name");
    return;
  }

  $("weatherStatus").textContent = "Loading forecast for " + city + "...";

  try {
    const place = await geocode(city);

    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max&timezone=auto&forecast_days=7`;

    const r = await fetch(url);
    if (!r.ok) throw new Error("Weather service unavailable");

    const d = await r.json();

    $("tempNow").textContent =
      Math.round(d.current.temperature_2m) + "\u00B0C";

    $("humidityNow").textContent =
      d.current.relative_humidity_2m + "%";

    $("rainNow").textContent =
      Number(d.current.precipitation).toFixed(1) + " mm";

    $("weatherDesc").textContent =
      weatherCodes[d.current.weather_code]?.[1] || "Current conditions";

      Math.round(d.current.temperature_2m) + "\u00B0C";
    $("cropHumidity").value = d.current.relative_humidity_2m;
    $("rainfall").value = Math.round(d.daily.precipitation_sum[0] || 0);

    $("weatherStatus").textContent =
      `7-day forecast for ${place.name}${place.admin1 ? ", " + place.admin1 : ""} \u00B7 ${place.country}`;

    $("forecastGrid").innerHTML = d.daily.time.map((date, i) => {
      const code = d.daily.weather_code[i];
      const icon = weatherCodes[code]?.[0] || "\uD83C\uDF24\uFE0F";

      const day = new Date(date + "T12:00:00")
        .toLocaleDateString(getMarketLocale(), {weekday:"short"});

      return `
        <div class="day-card">
          <b>${i === 0 ? "Today" : day}</b>
          <div class="weather-icon">${icon}</div>
          <strong>${Math.round(d.daily.temperature_2m_max[i])}\u00B0 / ${Math.round(d.daily.temperature_2m_min[i])}\u00B0</strong>
          <small>\uD83C\uDF27\uFE0F ${d.daily.precipitation_sum[i]} mm</small>
          <small>${d.daily.precipitation_probability_max[i]}% rain chance</small>
        </div>
      `;
    }).join("");

  } catch (e) {
    $("weatherStatus").textContent =
      e.message + " Check internet and try again.";

    $("forecastGrid").innerHTML =
      '<div class="result-placeholder">Weather forecast could not be loaded.</div>';
  }
}

$("loadWeather").addEventListener("click", loadWeather);
loadWeather();


// ---------------- CROP RECOMMENDATION ----------------

function num(id) {
  return Number($(id).value);
}

async function analyseFarm() {
  const button = $("recommendBtn");

  if ($("soilMode").value === "farmer") {
    showFarmerGuidance();
    return;
  }

  const n = num("n");
  const p = num("p");
  const k = num("k");
  const ph = num("ph");
  const temp = num("cropTemp");
  const hum = num("cropHumidity");
  const rain = num("rainfall");
  const soil = $("soilType").value;

  const values = [n, p, k, ph, temp, hum, rain];

  if (values.some(v => !Number.isFinite(v))) {
    toast("Please enter valid farm values");
    return;
  }

  if (ph < 0 || ph > 14 || hum < 0 || hum > 100) {
    toast("Please check pH and humidity values");
    return;
  }

  if (n < 0 || p < 0 || k < 0 || rain < 0) {
    toast("NPK and rainfall cannot be negative");
    return;
  }

  button.disabled = true;
  button.textContent = "Analysing...";

  $("cropResults").innerHTML =
    '<div class="result-placeholder">Running your trained crop recommendation model...</div>';

  try {
    const response = await fetch("/api/crop-recommend", {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({
        N:n,
        P:p,
        K:k,
        temperature:temp,
        humidity:hum,
        ph:ph,
        rainfall:rain
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Crop model prediction failed");
    }

    const results = data.top_predictions || [];

    $("suitability").textContent =
      data.confidence === null
        ? "Predicted"
        : data.confidence >= 70
          ? "Good match"
          : data.confidence >= 40
            ? "Moderate"
            : "Review";

    $("cropResults").innerHTML = `
      <div class="result-card">
        <div class="crop-emoji"><i data-lucide="wheat" class="pro-icon"></i></div>
        <h3>Recommended crop</h3>
        <div class="score">${escapeHtml(data.recommended_crop)}</div>
        <p>
          Model confidence:
          ${data.confidence === null ? "Not available" : Number(data.confidence).toFixed(2) + "%"}
        </p>
        <p><b>Prediction from your trained Random Forest model.</b></p>
      </div>

      ${results.filter(item =>
  String(item.crop).toLowerCase() !==
  String(data.recommended_crop).toLowerCase()
).slice(0, 3).map((item, i) => `
        <div class="result-card">
          <div class="crop-emoji"><i data-lucide="sprout" class="pro-icon"></i></div>
          <h3>${escapeHtml(item.crop)}</h3>
          <div class="score">
            ${item.confidence === null ? "Confidence unavailable" : Number(item.confidence).toFixed(4) + "% "}<span>confidence</span>
          </div>
          <p>Alternative model prediction.</p>
        </div>
      `).join("")}
    `;

    if (window.lucide) lucide.createIcons();
    updateSoilAnalysis(n, p, k, ph, rain, soil);

    toast("Crop recommendation completed!");

  } catch (e) {
    $("cropResults").innerHTML = `
      <div class="result-placeholder">
        <b>Could not get crop prediction</b>
        <p>${escapeHtml(e.message)}</p>
        <p>Check that the backend is running and the crop model loaded.</p>
      </div>
    `;

    $("suitability").textContent = "Not available";
    toast("Crop model prediction failed");

  } finally {
    button.disabled = false;
    button.textContent = "\u2728 Analyse my farm";
  }
}


function getCropEmoji(cropName) {
  const name = String(cropName).toLowerCase();
  let icon = "sprout";

  if (name.includes("cotton")) icon = "flower-2";
  else if (name.includes("soybean")) icon = "bean";
  else if (name.includes("sorghum") || name.includes("jowar")) icon = "wheat";
  else if (name.includes("wheat")) icon = "wheat";
  else if (name.includes("chickpea") || name.includes("chana") ||
           name.includes("bean") || name.includes("lentil")) icon = "bean";
  else if (name.includes("groundnut") || name.includes("peanut")) icon = "nut";
  else if (name.includes("maize") || name.includes("corn")) icon = "wheat";
  else if (name.includes("coconut")) icon = "citrus";
  else if (name.includes("rice")) icon = "wheat";
  else if (name.includes("mustard")) icon = "flower-2";

  return `<i data-lucide="${icon}" class="pro-icon" aria-hidden="true"></i>`;
}
function showFarmerGuidance() {
  const soil = $("soilType").value;
  const water = $("irrigationType").value;
  const temp = Number($("cropTemp").value);
  const rain = Number($("rainfall").value);

  const cropOptions = {
    "Black soil": [
      ["Cotton", "Black soil retains moisture and can support cotton.", "Moderate; avoid waterlogging."],
      ["Soybean", "A common crop option for suitable black-soil regions.", "Needs adequate moisture, especially during growth."],
      ["Sorghum (Jowar)", "A relatively hardy crop option for suitable conditions.", "Lower water requirement than many field crops."],
      ["Chickpea (Chana)", "Can be considered in suitable post-monsoon conditions.", "Avoid excess irrigation."],
      ["Wheat", "An option where the local winter season and irrigation suit it.", "Needs timely irrigation."]
    ],
    "Alluvial soil": [
      ["Wheat", "Alluvial soil can support wheat in suitable winter-growing regions.", "Needs timely irrigation."],
      ["Maize", "Can grow in many well-drained alluvial soils.", "Needs regular moisture."],
      ["Rice", "Suitable where water availability and local season support rice.", "Requires reliable water supply."],
      ["Chickpea (Chana)", "A possible pulse crop in suitable seasonal conditions.", "Avoid waterlogging."],
      ["Mustard", "Can be considered in suitable winter conditions.", "Usually needs limited, timely irrigation."]
    ],
    "Red soil": [
      ["Groundnut", "Can suit well-managed, well-drained red soils.", "Needs moisture at important growth stages."],
      ["Pigeon pea (Tur)", "A common pulse option in suitable red-soil regions.", "Relatively drought tolerant once established."],
      ["Pearl millet (Bajra)", "A hardy option for many lower-rainfall areas.", "Relatively low water requirement."],
      ["Finger millet (Ragi)", "Can suit several red-soil farming regions.", "Needs moisture during establishment."],
      ["Sorghum (Jowar)", "A hardy cereal option for suitable local conditions.", "Relatively low water requirement."]
    ],
    "Laterite soil": [
      ["Cashew", "A possible horticulture option in suitable laterite regions.", "Young plants need care during dry periods."],
      ["Coconut", "Can suit humid, suitable coastal and laterite regions.", "Needs dependable moisture."],
      ["Finger millet (Ragi)", "Can be considered in suitable local growing seasons.", "Needs moisture during establishment."],
      ["Pigeon pea (Tur)", "A pulse option for suitable well-drained fields.", "Avoid prolonged waterlogging."],
      ["Groundnut", "Can suit selected well-drained laterite fields.", "Needs moisture at key growth stages."]
    ],
    "Sandy soil": [
      ["Pearl millet (Bajra)", "A hardy option for many sandy and dry regions.", "Relatively low water requirement."],
      ["Groundnut", "Can grow in suitable loose, well-drained sandy soils.", "Needs timely moisture."],
      ["Cluster bean (Guar)", "A possible option in suitable dry regions.", "Relatively drought tolerant."],
      ["Chickpea (Chana)", "Can be considered in suitable cool-season conditions.", "Avoid excess irrigation."],
      ["Watermelon", "Can suit warm, well-drained sandy fields where water is available.", "Needs planned irrigation."]
    ],
    "Clay soil": [
      ["Rice", "Can suit clay fields that retain water, where local conditions support rice.", "Needs suitable water management."],
      ["Wheat", "Can be considered where drainage and winter conditions are suitable.", "Avoid standing water."],
      ["Lentil (Masoor)", "A possible pulse option in suitable drained fields.", "Avoid waterlogging."],
      ["Chickpea (Chana)", "Can suit suitable post-monsoon conditions.", "Avoid excess irrigation."],
      ["Mustard", "Can be considered in suitable winter conditions.", "Needs good drainage."]
    ]
  };

  let crops = (cropOptions[soil] || cropOptions["Alluvial soil"]).slice();

  if (water === "Rainfed (rain only)") {
    const hardy = ["Sorghum (Jowar)", "Pearl millet (Bajra)", "Finger millet (Ragi)",
                   "Pigeon pea (Tur)", "Cluster bean (Guar)", "Chickpea (Chana)"];
    crops.sort((a, b) => (hardy.includes(b[0]) ? 1 : 0) - (hardy.includes(a[0]) ? 1 : 0));
  }

  const weatherTips = [];
  if (Number.isFinite(temp)) {
    if (temp >= 35) weatherTips.push("High temperature: check crop heat tolerance and avoid transplanting during the hottest part of the day.");
    else if (temp <= 12) weatherTips.push("Cool weather: check the local sowing window and protect sensitive young plants.");
    else weatherTips.push("Check the local seasonal forecast before sowing; one day's temperature cannot confirm full-season suitability.");
  }
  if (Number.isFinite(rain)) {
    if (rain >= 25) weatherTips.push("Rain is forecast: check field drainage and avoid unnecessary irrigation.");
    else if (rain <= 2) weatherTips.push("Little rain is forecast: plan irrigation according to crop stage and soil moisture.");
    else weatherTips.push("Monitor rainfall and field moisture before changing your irrigation schedule.");
  }

  const waterTip = water === "Rainfed (rain only)"
    ? "Rainfed farming selected: give priority to hardy crops and confirm expected seasonal rainfall."
    : "Water source: " + water + ". Check water availability, quality and irrigation cost before selecting a crop.";

  $("suitability").textContent = "5 suggested crops";
  $("cropResults").innerHTML = `
  <section class="farmer-crop-results">
    <div class="farmer-results-heading">
      <h3>5 crop options for your farm</h3>
      <p>Suggested crops based on your selected soil type and water source.</p>
    </div>
    <div class="result-grid">
      ${crops.map((c, i) => `
        <div class="result-card">
          <div class="crop-emoji">${getCropEmoji(c[0])}</div>
          <h3>${escapeHtml(c[0])}</h3>
          <div class="score">Preliminary suitable option</div>
          <p>${escapeHtml(c[1])}</p>
          <p><b>Water guidance:</b> ${escapeHtml(c[2])}</p>
        </div>
      `).join("")}
    </div>
    <p class="note">These are indicative crop suggestions, not verified ML predictions. Final suitability depends on season, local climate and actual soil conditions. Confirm with your nearest Krishi Vigyan Kendra (KVK) or agriculture officer.</p>
  </section>
`;

  if (window.lucide) lucide.createIcons();

  $("soilAnalysis").innerHTML = `
    <div class="soil-symbol">&#129514;</div>
    <b>${escapeHtml(soil)}</b>
    <p>Soil test values have not been provided.</p>
    <p>Actual N-P-K and pH values are still needed for a scientific nutrient-based recommendation.</p>
  `;

  const tips = [
    waterTip,
    ...weatherTips,
    "Check the current local sowing season, nearby mandi demand and advice from your KVK before choosing a crop.",
    "Get a soil test to confirm nutrient levels and fertiliser requirements."
  ];
  const localizedTips = tips.map(t => {
    if ($("languageSelect")?.value !== "mr") return t;

    const translations = {
    // NO SELECTION MARATHI TRANSLATIONS
      "Add your farm details to receive practical suggestions.": "à¤‰à¤ªà¤¯à¥à¤•à¥à¤¤ à¤®à¤¾à¤°à¥à¤—à¤¦à¤°à¥à¤¶à¤¨ à¤®à¤¿à¤³à¤µà¤£à¥à¤¯à¤¾à¤¸à¤¾à¤ à¥€ à¤¤à¥à¤®à¤šà¥à¤¯à¤¾ à¤¶à¥‡à¤¤à¤¾à¤šà¥€ à¤®à¤¾à¤¹à¤¿à¤¤à¥€ à¤­à¤°à¤¾.",
      "Check local irrigation and drainage conditions.": "à¤¸à¥à¤¥à¤¾à¤¨à¤¿à¤• à¤¸à¤¿à¤‚à¤šà¤¨ à¤†à¤£à¤¿ à¤ªà¤¾à¤£à¥à¤¯à¤¾à¤šà¥à¤¯à¤¾ à¤¨à¤¿à¤šà¤±à¥à¤¯à¤¾à¤šà¥€ à¤ªà¤°à¤¿à¤¸à¥à¤¥à¤¿à¤¤à¥€ à¤¤à¤ªà¤¾à¤¸à¤¾.",
      "Consult your local Krishi Vigyan Kendra for region-specific advice.": "à¤¤à¥à¤®à¤šà¥à¤¯à¤¾ à¤­à¤¾à¤—à¤¾à¤¸à¤¾à¤ à¥€ à¤¯à¥‹à¤—à¥à¤¯ à¤¸à¤²à¥à¤²à¤¾ à¤˜à¥‡à¤£à¥à¤¯à¤¾à¤¸à¤¾à¤ à¥€ à¤œà¤µà¤³à¤šà¥à¤¯à¤¾ à¤•à¥ƒà¤·à¥€ à¤µà¤¿à¤œà¥à¤žà¤¾à¤¨ à¤•à¥‡à¤‚à¤¦à¥à¤°à¤¾à¤¶à¥€ (KVK) à¤¸à¤‚à¤ªà¤°à¥à¤• à¤¸à¤¾à¤§à¤¾.",
      "Check the local seasonal forecast before sowing; one day's temperature cannot confirm full-season suitability.": "à¤ªà¥‡à¤°à¤£à¥€à¤ªà¥‚à¤°à¥à¤µà¥€ à¤¸à¥à¤¥à¤¾à¤¨à¤¿à¤• à¤¹à¤‚à¤—à¤¾à¤®à¥€ à¤¹à¤µà¤¾à¤®à¤¾à¤¨à¤¾à¤šà¤¾ à¤…à¤‚à¤¦à¤¾à¤œ à¤¤à¤ªà¤¾à¤¸à¤¾. à¤à¤•à¤¾ à¤¦à¤¿à¤µà¤¸à¤¾à¤šà¥à¤¯à¤¾ à¤¤à¤¾à¤ªà¤®à¤¾à¤¨à¤¾à¤µà¤°à¥‚à¤¨ à¤¸à¤‚à¤ªà¥‚à¤°à¥à¤£ à¤¹à¤‚à¤—à¤¾à¤®à¤¾à¤¤à¥€à¤² à¤ªà¥€à¤•à¤¯à¥‹à¤—à¥à¤¯à¤¤à¤¾ à¤ à¤°à¤µà¤¤à¤¾ à¤¯à¥‡à¤¤ à¤¨à¤¾à¤¹à¥€.",
      "Little rain is forecast: plan irrigation according to crop stage and soil moisture.": "à¤•à¤®à¥€ à¤ªà¤¾à¤µà¤¸à¤¾à¤šà¤¾ à¤…à¤‚à¤¦à¤¾à¤œ à¤†à¤¹à¥‡. à¤ªà¤¿à¤•à¤¾à¤šà¥€ à¤…à¤µà¤¸à¥à¤¥à¤¾ à¤†à¤£à¤¿ à¤®à¤¾à¤¤à¥€à¤¤à¥€à¤² à¤“à¤²à¤¾à¤µà¤¾ à¤²à¤•à¥à¤·à¤¾à¤¤ à¤˜à¥‡à¤Šà¤¨ à¤¸à¤¿à¤‚à¤šà¤¨à¤¾à¤šà¥‡ à¤¨à¤¿à¤¯à¥‹à¤œà¤¨ à¤•à¤°à¤¾.",
      "Rainfed farming selected: give priority to hardy crops and confirm expected seasonal rainfall.": "à¤ªà¤¾à¤µà¤¸à¤¾à¤µà¤° à¤…à¤µà¤²à¤‚à¤¬à¥‚à¤¨ à¤¶à¥‡à¤¤à¥€ à¤¨à¤¿à¤µà¤¡à¤²à¥€ à¤†à¤¹à¥‡. à¤•à¤®à¥€ à¤ªà¤¾à¤£à¥à¤¯à¤¾à¤¤ à¤¤à¤— à¤§à¤°à¤£à¤¾à¤±à¥à¤¯à¤¾ à¤ªà¤¿à¤•à¤¾à¤‚à¤¨à¤¾ à¤ªà¥à¤°à¤¾à¤§à¤¾à¤¨à¥à¤¯ à¤¦à¥à¤¯à¤¾ à¤†à¤£à¤¿ à¤¹à¤‚à¤—à¤¾à¤®à¥€ à¤ªà¤¾à¤µà¤¸à¤¾à¤šà¤¾ à¤…à¤‚à¤¦à¤¾à¤œ à¤¤à¤ªà¤¾à¤¸à¤¾.",
      "Check the current local sowing season, nearby mandi demand and advice from your KVK before choosing a crop.": "à¤ªà¥€à¤• à¤¨à¤¿à¤µà¤¡à¤£à¥à¤¯à¤¾à¤ªà¥‚à¤°à¥à¤µà¥€ à¤¸à¥à¤¥à¤¾à¤¨à¤¿à¤• à¤ªà¥‡à¤°à¤£à¥€à¤šà¤¾ à¤¹à¤‚à¤—à¤¾à¤®, à¤œà¤µà¤³à¤šà¥à¤¯à¤¾ à¤®à¤‚à¤¡à¤ˆà¤¤à¥€à¤² à¤®à¤¾à¤—à¤£à¥€ à¤†à¤£à¤¿ à¤•à¥ƒà¤·à¥€ à¤µà¤¿à¤œà¥à¤žà¤¾à¤¨ à¤•à¥‡à¤‚à¤¦à¥à¤°à¤¾à¤šà¤¾ (KVK) à¤¸à¤²à¥à¤²à¤¾ à¤¤à¤ªà¤¾à¤¸à¤¾.",
      "Get a soil test to confirm nutrient levels and fertiliser requirements.": "à¤®à¤¾à¤¤à¥€à¤¤à¥€à¤² à¤ªà¥‹à¤·à¤•à¤¦à¥à¤°à¤µà¥à¤¯à¤¾à¤‚à¤šà¥‡ à¤ªà¥à¤°à¤®à¤¾à¤£ à¤†à¤£à¤¿ à¤–à¤¤à¤¾à¤‚à¤šà¥€ à¤—à¤°à¤œ à¤¨à¤¿à¤¶à¥à¤šà¤¿à¤¤ à¤•à¤°à¤£à¥à¤¯à¤¾à¤¸à¤¾à¤ à¥€ à¤®à¤¾à¤¤à¥€ à¤ªà¤°à¥€à¤•à¥à¤·à¤£ à¤•à¤°à¥‚à¤¨ à¤˜à¥à¤¯à¤¾."
    };

    if (t.startsWith("Water source: ")) {
      const waterNames = {
        "Rainfed (rain only)": "à¤ªà¤¾à¤µà¤¸à¤¾à¤µà¤° à¤…à¤µà¤²à¤‚à¤¬à¥‚à¤¨ à¤¶à¥‡à¤¤à¥€",
        "à¤ªà¤¾à¤µà¤¸à¤¾à¤µà¤° à¤…à¤µà¤²à¤‚à¤¬à¥‚à¤¨ à¤¶à¥‡à¤¤à¥€": "à¤ªà¤¾à¤µà¤¸à¤¾à¤µà¤° à¤…à¤µà¤²à¤‚à¤¬à¥‚à¤¨ à¤¶à¥‡à¤¤à¥€",
        "Well water": "à¤µà¤¿à¤¹à¤¿à¤°à¥€à¤šà¥‡ à¤ªà¤¾à¤£à¥€",
        "à¤¬à¥‹à¤…à¤°à¤µà¥‡à¤²": "à¤¬à¥‹à¤…à¤°à¤µà¥‡à¤²",
        "Borewell": "à¤¬à¥‹à¤…à¤°à¤µà¥‡à¤²",
        "Canal water": "à¤•à¤¾à¤²à¤µà¥à¤¯à¤¾à¤šà¥‡ à¤ªà¤¾à¤£à¥€",
        "à¤•à¤¾à¤²à¤µà¥à¤¯à¤¾à¤šà¥‡ à¤ªà¤¾à¤£à¥€": "à¤•à¤¾à¤²à¤µà¥à¤¯à¤¾à¤šà¥‡ à¤ªà¤¾à¤£à¥€",
        "Drip or sprinkler": "à¤ à¤¿à¤¬à¤• à¤•à¤¿à¤‚à¤µà¤¾ à¤¤à¥à¤·à¤¾à¤° à¤¸à¤¿à¤‚à¤šà¤¨"
      };
      const selectedWater = waterNames[water] || water;
      return `à¤ªà¤¾à¤£à¥à¤¯à¤¾à¤šà¤¾ à¤¸à¥à¤°à¥‹à¤¤: ${selectedWater}. à¤ªà¥€à¤• à¤¨à¤¿à¤µà¤¡à¤£à¥à¤¯à¤¾à¤ªà¥‚à¤°à¥à¤µà¥€ à¤ªà¤¾à¤£à¥à¤¯à¤¾à¤šà¥€ à¤‰à¤ªà¤²à¤¬à¥à¤§à¤¤à¤¾, à¤—à¥à¤£à¤µà¤¤à¥à¤¤à¤¾ à¤†à¤£à¤¿ à¤¸à¤¿à¤‚à¤šà¤¨à¤¾à¤šà¤¾ à¤–à¤°à¥à¤š à¤¤à¤ªà¤¾à¤¸à¤¾.`;
    }

    return translations[t] || t;
  });

  $("recommendations").innerHTML =
    localizedTips.map(t => `<li><i data-lucide="leaf" class="pro-icon"></i> ${escapeHtml(t)}</li>`).join("");

  if (window.lucide) lucide.createIcons();
  toast("5 suggested crops displayed");
}
function updateSoilAnalysis(n, p, k, ph, rain, soil) {
  const phText =
    ph < 5.5 ? "Acidic" :
    ph > 7.5 ? "Alkaline" :
    "Near-neutral";

  const nutrient = v =>
    v < 30 ? "Lower screening band" :
    v < 80 ? "Moderate screening band" :
    "Higher screening band";

  if (window.lucide) lucide.createIcons();

  $("soilAnalysis").innerHTML = `
    <div class="soil-symbol">&#129514;</div>
    <b><span>${escapeHtml(soil)}</span> - <span>${phText}</span> pH</b>
    <p><b>Nitrogen (N):</b> ${nutrient(n)} (${n})</p>
    <p><b>Phosphorus (P):</b> ${nutrient(p)} (${p})</p>
    <p><b>Potassium (K):</b> ${nutrient(k)} (${k})</p>
    <p><b>Soil pH:</b> ${ph} - ${phText}</p>
    <p><b>Today's forecast rainfall:</b> ${rain} mm</p>
    <p style="margin-top:8px">These are general screening bands, not confirmed nutrient deficiencies. Requirements vary by crop and soil test.</p>
  `;

  const tips = [];

  if (ph < 5.5) {
    tips.push("Soil is acidic. Ask a soil laboratory whether lime is suitable for your crop and field.");
  } else if (ph > 7.5) {
    tips.push("Soil is alkaline. Test salinity and micronutrient availability before treatment.");
  } else {
    tips.push("pH is in the near-neutral screening range. Maintain organic matter and monitor soil condition.");
  }

  if (n < 40) {
    tips.push("Review nitrogen status with a soil test before deciding on fertiliser.");
  }

  if (p < 25) {
    tips.push("Check phosphorus availability and follow crop-specific soil-test advice.");
  }

  if (k < 25) {
    tips.push("Check potassium status before selecting a fertiliser application.");
  }

  if (rain <= 0) {
    tips.push("No rainfall is forecast for today. Check soil moisture before irrigation.");
  } else if (rain >= 25) {
    tips.push("Rain is forecast today. Check field drainage and avoid waterlogging.");
  } else {
    tips.push("Monitor soil moisture and adjust irrigation to crop growth and field conditions.");
  }

  tips.push("Add well-decomposed organic matter where suitable and avoid burning crop residues.");
  tips.push("Use certified seeds and follow the recommended sowing window for your area.");
  tips.push("Check local KVK guidance and soil-test recommendations before applying fertilisers.");

  $("recommendations").innerHTML =
    tips.slice(0, 7).map(t => `<li><i data-lucide="leaf" class="pro-icon"></i> <span>${escapeHtml(t)}</span></li>`).join("");
  if (window.lucide) lucide.createIcons();
}

$("recommendBtn").addEventListener("click", analyseFarm);



 // ---------------- PLANT PHOTO PREVIEW & AI ANALYSIS ----------------

let selectedPlantFile = null;

function handlePlantPhoto(file) {
  if (!file) return;

  if (!file.type.startsWith("image/")) {
    toast("Please select an image file.");
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    toast("Image must be smaller than 10 MB.");
    return;
  }

  selectedPlantFile = file;
  const url = URL.createObjectURL(file);
  $("uploadPreview").innerHTML =
    `<img src="${url}" alt="Selected plant photo">`;

  const isTomato = $("plantCrop").value === "Tomato";
  $("analyzeDisease").disabled = !isTomato;
  $("diseaseStatus").textContent = isTomato
    ? "Photo ready. Tomato screening is available."
    : "This crop is not supported yet. Only Tomato is currently supported.";
  $("diseaseResult").classList.add("hidden");
}

$("plantPhoto").addEventListener("change", e => {
  handlePlantPhoto(e.target.files?.[0]);
});

$("cameraPhoto").addEventListener("change", e => {
  handlePlantPhoto(e.target.files?.[0]);
});

$("openCamera").addEventListener("click", () => {
  $("cameraPhoto").click();
});

$("plantCrop").addEventListener("change", () => {
  const isTomato = $("plantCrop").value === "Tomato";
  $("analyzeDisease").disabled = !selectedPlantFile || !isTomato;
  $("diseaseStatus").textContent = isTomato
    ? (selectedPlantFile ? "Photo ready for Tomato screening." : "Choose or take a photo.")
    : "Sorry, only Tomato disease detection is currently available.";
  $("diseaseResult").classList.add("hidden");
});

$("analyzeDisease").addEventListener("click", async () => {
  const file = selectedPlantFile;

  if (!file) {
    toast("Please select a photo first.");
    return;
  }

  if ($("plantCrop").value !== "Tomato") {
    toast("Only Tomato disease detection is currently supported.");
    return;
  }

  const button = $("analyzeDisease");
  const status = $("diseaseStatus");
  const result = $("diseaseResult");

  button.disabled = true;
  button.textContent = "Analyzing...";
  status.textContent = "AI model is analyzing your photo...";

  try {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch("http://127.0.0.1:8001/api/predict", {
      method: "POST",
      body: formData
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Prediction failed");
    }

    result.innerHTML = `
      <h3>\uD83C\uDF3F Disease Detection Result</h3>
      <h2>${escapeHtml(data.disease)}</h2>
      <p>Confidence: <b>${Number(data.confidence).toFixed(2)}%</b></p>

      <h4>Top Predictions</h4>

      ${(data.top_predictions || []).map(item => `
        <p>
          ${escapeHtml(item.disease)}
          <b>${Number(item.confidence).toFixed(2)}%</b>
        </p>
      `).join("")}

      <h4>Recommendations</h4>

      <ul>
        ${(data.recommendations || []).map(item =>
          `<li>${escapeHtml(item)}</li>`
        ).join("")}
      </ul>

      <p class="notice">
        AI screening is not a laboratory diagnosis.
        Confirm with an agriculture expert.
      </p>
    `;

    result.classList.remove("hidden");
    status.textContent = "Analysis completed!";
    toast("Disease prediction successful!");

  } catch (error) {
    result.innerHTML =
      `<p>Analysis failed: ${escapeHtml(error.message)}</p>`;

    result.classList.remove("hidden");
    status.textContent = "Analysis failed.";

  } finally {
    button.disabled = false;
    button.textContent = "\uD83D\uDD2C Analyse disease";
  }
});

$("photoHelp").addEventListener("click", () => {
  $("photoTips").classList.toggle("hidden");
});


// ---------------- TOMATO PRICE FORECAST ----------------

function getMarketLocale() {
  const lang = document.getElementById("languageSelect")?.value || "en";
  return lang === "mr" ? "mr-IN" : lang === "hi" ? "hi-IN" : "en-IN";
}

let priceForecast = [];

async function loadPrices() {
  const crop = $("marketCrop").value;

  $("priceChart").style.display = "block";

  $("priceTable").innerHTML =
    '<div class="result-placeholder">Loading saved " + crop + " forecast...</div>';

  try {
    const response = await fetch("/api/price-forecast?crop=" + encodeURIComponent(crop));
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Could not load price forecast");
    }

    priceForecast = data.forecasts || [];

    if (!priceForecast.length) {
      throw new Error("No forecast data found.");
    }

    const marketLang = document.getElementById("languageSelect")?.value || "en";
      $("marketLocation").value =
        marketLang === "mr" ? "à¤ªà¥à¤£à¥‡ (à¤ªà¤¿à¤‚à¤ªà¤°à¥€)" :
        marketLang === "hi" ? "à¤ªà¥à¤£à¥‡ (à¤ªà¤¿à¤‚à¤ªà¤°à¥€)" :
        "Pune district";

    const description = document.querySelector("#market .section-heading .muted");
    if (description) {
      description.textContent =
        "Saved 7-day " + crop + " price forecast from historical mandi data.";
    }

    const label = document.querySelector("#market .demo-label");
    if (label) {
      label.textContent = "ML FORECAST \u00B7 HISTORICAL DATA";
    }

    drawPriceChart();

    $("priceTable").innerHTML = priceForecast.map(item => {
      const date = new Date(item.date + "T12:00:00");

      const label = date.toLocaleDateString(getMarketLocale(), {
        day:"2-digit",
        month:"short"
      });

      return `
        <div class="price-day">
          <span>${label}</span>
          <b>\u20B9${Number(item.predicted_price).toLocaleString("en-IN", {maximumFractionDigits:2})}</b>
          <span>per quintal*</span>
        </div>
      `;
    }).join("");

  } catch (e) {
    $("priceTable").innerHTML = `
      <div class="result-placeholder">
        <b>Price forecast unavailable</b>
        <p>${escapeHtml(e.message)}</p>
      </div>
    `;

    $("priceChart").style.display = "none";
  }
}


async function loadLiveMandi() {
  const crop = $("marketCrop").value;
  const status = $("liveMandiStatus");
  const table = $("liveMandiTable");

  status.textContent = "Fetching live " + crop + " mandi rates for Pune...";
  table.innerHTML = "";

  try {
    const url = "/api/mandi-live?crop=" + encodeURIComponent(crop)
      + "&state=Maharashtra&district=Pune";

    const response = await fetch(url);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Live mandi data unavailable.");
    }

    if (!data.records || !data.records.length) {
      status.textContent = "No current " + crop + " records found for Pune district.";
      return;
    }

    status.textContent =
      data.count + " live market record(s) · " + data.source;

    table.innerHTML = data.records.map(item => `
      <div class="price-day">
        <span>
          <b>${escapeHtml(item.market || item.district)}</b>
          <small>${escapeHtml(item.arrival_date || "")}</small>
        </span>
        <b>\u20B9${Number(item.modal_price).toLocaleString("en-IN")}</b>
        <span>Min \u20B9${Number(item.min_price).toLocaleString("en-IN")}
        \u2013 Max \u20B9${Number(item.max_price).toLocaleString("en-IN")}</span>
      </div>
    `).join("");

  } catch (error) {
    status.textContent = "Live mandi data unavailable: " + error.message;
  }
}


function drawPriceChart() {
  const canvas = $("priceChart");
  if (!canvas) return;

  const ctx = canvas.getContext("2d");
  const rows = priceForecast
    .map(x => ({
      value: Number(x.predicted_price),
      date: x.date
    }))
    .filter(x => Number.isFinite(x.value));

  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  if (!rows.length) return;

  const values = rows.map(x => x.value);
  const labels = rows.map(x =>
    new Date(x.date + "T12:00:00").toLocaleDateString(
      getMarketLocale(),
      { day: "2-digit", month: "short" }
    )
  );

  const pad = { l: 88, r: 65, t: 48, b: 48 };

  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const spread = maxValue - minValue;
  const extra = spread === 0
    ? Math.max(maxValue * 0.08, 1)
    : spread * 0.22;

  const min = minValue - extra;
  const max = maxValue + extra;
  const range = max - min || 1;
  const chartBottom = h - pad.b;

  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Horizontal grid and darker price labels
  for (let i = 0; i < 5; i++) {
    const y = pad.t + (chartBottom - pad.t) * i / 4;
    const value = max - range * i / 4;

    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(w - pad.r, y);
    ctx.strokeStyle = "#dce7e2";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#263d35";
    ctx.font = "bold 13px Segoe UI";
    ctx.textAlign = "right";
    ctx.fillText(
      "\u20B9" + Math.round(value).toLocaleString("en-IN"),
      pad.l - 12,
      y + 4
    );
  }

  const pts = values.map((v, i) => ({
    x: pad.l + (w - pad.l - pad.r) *
      (values.length === 1 ? 0.5 : i / (values.length - 1)),
    y: pad.t + (chartBottom - pad.t) * (max - v) / range
  }));

  function traceSmoothLine() {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);

    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const midX = (prev.x + curr.x) / 2;
      const midY = (prev.y + curr.y) / 2;

      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    }

    const last = pts[pts.length - 1];
    ctx.lineTo(last.x, last.y);
  }

  // Soft green gradient below the curve
  traceSmoothLine();
  ctx.lineTo(pts[pts.length - 1].x, chartBottom);
  ctx.lineTo(pts[0].x, chartBottom);
  ctx.closePath();

  const areaGradient = ctx.createLinearGradient(0, pad.t, 0, chartBottom);
  areaGradient.addColorStop(0, "rgba(35,132,91,0.25)");
  areaGradient.addColorStop(1, "rgba(35,132,91,0.015)");

  ctx.fillStyle = areaGradient;
  ctx.fill();

  // Smooth dark green forecast line
  traceSmoothLine();
  ctx.strokeStyle = "#176b45";
  ctx.lineWidth = 4;
  ctx.shadowColor = "rgba(23,107,69,0.18)";
  ctx.shadowBlur = 7;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Markers, bold price values and dates
  pts.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#176b45";
    ctx.fill();

    ctx.fillStyle = "#183c2d";
    ctx.font = "bold 12px Segoe UI";
    ctx.textAlign = "center";

    const priceLabel = "\u20B9" +
      Math.round(values[i]).toLocaleString("en-IN");

    ctx.fillText(priceLabel, p.x, Math.max(19, p.y - 14));

    ctx.fillStyle = "#344b42";
    ctx.font = "bold 12px Segoe UI";
    ctx.fillText(labels[i], p.x, h - 15);
  });
}


$("soilMode").addEventListener("change", () => {
  const farmerMode = $("soilMode").value === "farmer";
  $("labFields").style.display = farmerMode ? "none" : "contents";
  $("weatherFields").style.display = farmerMode ? "none" : "contents";
  $("farmerFields").style.display = farmerMode ? "block" : "none";
});

$("marketCrop").addEventListener("change", loadPrices);
$("marketCrop").addEventListener("change", loadLiveMandi);
loadPrices();
loadLiveMandi();



