// Skycast — light version. APIs (no key): Open-Meteo, Nominatim, Wikipedia.
const $ = (id) => document.getElementById(id);

const CODES = {
  0:["☀️","Clear sky"],1:["🌤️","Mainly clear"],2:["⛅","Partly cloudy"],3:["☁️","Overcast"],
  45:["🌫️","Fog"],48:["🌫️","Rime fog"],51:["🌦️","Light drizzle"],53:["🌦️","Drizzle"],55:["🌧️","Heavy drizzle"],
  61:["🌧️","Light rain"],63:["🌧️","Rain"],65:["🌧️","Heavy rain"],66:["🌧️","Freezing rain"],67:["🌧️","Freezing rain"],
  71:["🌨️","Light snow"],73:["🌨️","Snow"],75:["❄️","Heavy snow"],77:["❄️","Snow grains"],
  80:["🌦️","Rain showers"],81:["🌧️","Rain showers"],82:["⛈️","Violent showers"],
  85:["🌨️","Snow showers"],86:["❄️","Heavy snow showers"],95:["⛈️","Thunderstorm"],96:["⛈️","Thunderstorm, hail"],99:["⛈️","Thunderstorm, hail"]
};
const wmo = (c) => CODES[c] || ["🌡️", "Unknown"];
const RAIN = [51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99];
const SNOW = [71,73,75,77,85,86];
const r = Math.round;

let place = null, data = null;

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json();
}

function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.add("hidden"), 3500);
}

async function geocode(name) {
  const d = await getJSON(
    "https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=" + encodeURIComponent(name)
  );
  const x = d.results && d.results[0];
  return x && { name: x.name, country: [x.admin1, x.country].filter(Boolean).join(", "), lat: x.latitude, lon: x.longitude };
}

function weather(lat, lon) {
  return getJSON(
    "https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon +
    "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
    "&timezone=auto&forecast_days=7"
  );
}

async function cityImage(name) {
  try {
    const d = await getJSON("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(name.replace(/ /g, "_")));
    return (d.thumbnail && d.thumbnail.source) || null;
  } catch { return null; }
}

function advice(feels, rain, code, wind) {
  let c;
  if (feels <= -15) c = ["🧥", "Extreme cold: down coat, thermal layers, hat, scarf, gloves."];
  else if (feels <= -5) c = ["🧥", "Very cold: winter coat, hat, scarf and gloves."];
  else if (feels <= 5) c = ["🧣", "Cold: warm jacket, sweater and a scarf."];
  else if (feels <= 12) c = ["🧥", "Chilly: a jacket or thick hoodie."];
  else if (feels <= 18) c = ["👕", "Mild: a light jacket or sweatshirt."];
  else if (feels <= 25) c = ["👕", "Comfortable: T-shirt and light trousers."];
  else if (feels <= 31) c = ["🩳", "Warm: shorts and a light T-shirt."];
  else c = ["🕶️", "Hot: light clothes, hat, sunglasses, water."];

  const tips = [{ e: c[0], t: c[1] }];
  if (SNOW.includes(code)) tips.push({ e: "🥾", t: "Snow expected: wear waterproof boots.", cls: "rain" });
  else if (rain >= 40 || RAIN.includes(code)) tips.push({ e: "☂️", t: "Take an umbrella! Rain chance: " + rain + "%.", cls: "rain" });
  else tips.push({ e: "😎", t: "No umbrella needed today.", cls: "dry" });
  if (wind >= 30) tips.push({ e: "💨", t: "Strong wind: wear a windproof layer." });
  return tips;
}

function render() {
  const c = data.current, d = data.daily;
  const [icon, desc] = wmo(c.weather_code);
  const rain = d.precipitation_probability_max[0] || 0;

  $("city").textContent = place.name;
  $("meta").textContent = place.country || "Selected location";
  $("icon").textContent = icon;
  $("temp").textContent = r(c.temperature_2m) + "°C";
  $("desc").textContent = desc;
  $("feels").textContent = r(c.apparent_temperature) + "°C";
  $("hum").textContent = c.relative_humidity_2m + "%";
  $("wind").textContent = r(c.wind_speed_10m) + " km/h";
  $("rain").textContent = rain + "%";

  $("advice").innerHTML = advice(c.apparent_temperature, rain, c.weather_code, c.wind_speed_10m)
    .map((t) => `<div class="tip ${t.cls || ""}"><span class="e">${t.e}</span><span>${t.t}</span></div>`).join("");

  $("days").innerHTML = d.time.map((date, i) => {
    const label = i === 0 ? "Today" : new Date(date + "T00:00").toLocaleDateString("en-US", { weekday: "short" });
    return `<div class="day"><div class="d">${label}</div><div class="i">${wmo(d.weather_code[i])[0]}</div>
      <b>${r(d.temperature_2m_max[i])}°</b> <span class="lo">${r(d.temperature_2m_min[i])}°</span>
      <div class="p">💧 ${d.precipitation_probability_max[i] || 0}%</div></div>`;
  }).join("");
}

async function load(p) {
  try {
    place = p;
    data = await weather(p.lat, p.lon);
    render();
    $("img").style.backgroundImage = "";
    const url = await cityImage(p.name);
    if (url && place === p) $("img").style.backgroundImage = `url("${url}")`;
    if ($("cmpOut").innerHTML) compare();
  } catch (e) {
    toast("Could not load weather: " + e.message);
  }
}

async function search() {
  const q = $("q").value.trim();
  if (!q) return;
  try {
    const p = await geocode(q);
    if (!p) return toast('City "' + q + '" not found');
    $("q").value = "";
    load(p);
  } catch (e) { toast("Search error: " + e.message); }
}

function myLocation() {
  if (!navigator.geolocation) return toast("Geolocation is not supported");
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const { latitude: lat, longitude: lon } = pos.coords;
    let name = "My location", country = "";
    try {
      const d = await getJSON("https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=en&lat=" + lat + "&lon=" + lon);
      const a = d.address || {};
      name = a.city || a.town || a.village || a.county || a.state || name;
      country = a.country || "";
    } catch {}
    load({ name, country, lat, lon });
  }, () => toast("Location access denied"), { timeout: 10000 });
}

async function compare() {
  const q = $("q2").value.trim(), msg = $("cmpMsg");
  if (!q) return (msg.textContent = "Enter a second city.");
  if (!data) return (msg.textContent = "Load a city first.");
  msg.textContent = "Loading…";
  try {
    const pb = await geocode(q);
    if (!pb) return (msg.textContent = 'City "' + q + '" not found.');
    const db = await weather(pb.lat, pb.lon);
    msg.textContent = "";
    showCompare(place, data, pb, db);
  } catch (e) { msg.textContent = "Error: " + e.message; }
}

function showCompare(pa, da, pb, db) {
  const a = da.current, b = db.current;
  const ra = da.daily.precipitation_probability_max[0] || 0;
  const rb = db.daily.precipitation_probability_max[0] || 0;
  const rows = [
    ["Condition", wmo(a.weather_code).join(" "), wmo(b.weather_code).join(" ")],
    ["Temperature", r(a.temperature_2m) + "°C", r(b.temperature_2m) + "°C", a.temperature_2m, b.temperature_2m, 1],
    ["Feels like", r(a.apparent_temperature) + "°C", r(b.apparent_temperature) + "°C", a.apparent_temperature, b.apparent_temperature, 1],
    ["Humidity", a.relative_humidity_2m + "%", b.relative_humidity_2m + "%", a.relative_humidity_2m, b.relative_humidity_2m, -1],
    ["Wind", r(a.wind_speed_10m) + " km/h", r(b.wind_speed_10m) + " km/h", a.wind_speed_10m, b.wind_speed_10m, -1],
    ["Rain chance", ra + "%", rb + "%", ra, rb, -1],
  ];
  const cell = (v, x, y, dir) => `<td class="${dir && x !== y && (x - y) * dir > 0 ? "win" : ""}">${v}</td>`;
  const diff = a.temperature_2m - b.temperature_2m;
  const verdict = Math.abs(diff) < 1
    ? "About the same temperature."
    : (diff > 0 ? pa.name : pb.name) + " is warmer by " + Math.abs(diff).toFixed(1) + "°C.";

  $("cmpOut").innerHTML = `<table><thead><tr><th></th><th>${pa.name}</th><th>${pb.name}</th></tr></thead><tbody>` +
    rows.map(([l, va, vb, na, nb, dir]) => `<tr><th>${l}</th>${cell(va, na, nb, dir)}${cell(vb, nb, na, dir)}</tr>`).join("") +
    `</tbody></table><div class="verdict">⚖️ ${verdict} Green = more comfortable.</div>`;
}

$("go").onclick = search;
$("q").onkeydown = (e) => e.key === "Enter" && search();
$("loc").onclick = myLocation;
$("cmp").onclick = compare;
$("q2").onkeydown = (e) => e.key === "Enter" && compare();

geocode("Bishkek").then((p) => p && load(p)).catch((e) => toast("Error: " + e.message));
