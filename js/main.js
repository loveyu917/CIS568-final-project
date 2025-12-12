
const csvFile = "data/data_clean_mapped_filtered.csv";
const topoFile = "data/world-110m.json";

const mapSvg = d3.select("#worldMap");
const mapWidth = +mapSvg.attr("width");
const mapHeight = +mapSvg.attr("height");
mapSvg.append("rect")
  .attr("x", 0)
  .attr("y", 0)
  .attr("width", mapWidth)
  .attr("height", mapHeight)
  .attr("fill", "#E6F2FA");   
const margin = { top: 20, right: 20, bottom: 40, left: 20 };
const innerWidth = mapWidth - margin.left - margin.right;
const innerHeight = mapHeight - margin.top - margin.bottom;

const mapG = mapSvg.append("g")
  .attr("transform", `translate(${margin.left},${margin.top})`);


const pieSvg = d3.select("#pieChart");
const pieWidth = +pieSvg.attr("width");
const pieHeight = +pieSvg.attr("height");

const pieRadius = Math.min(pieWidth, pieHeight) / 2 - 40;

const pieG = pieSvg.append("g")
  .attr("transform", `translate(${pieWidth * 0.35}, ${pieHeight * 0.55})`);

const barSvg = d3.select("#barChart");
const barWidth = +barSvg.attr("width");
const barHeight = +barSvg.attr("height");
barSvg.append("rect")
  .attr("x", 0)
  .attr("y", 0)
  .attr("width", barWidth)
  .attr("height", barHeight)
  .attr("fill", "#E8F5E9");  
const barMargin = { top: 40, right: 40, bottom: 40, left: 160 };
const barInnerWidth = barWidth - barMargin.left - barMargin.right;
const barInnerHeight = barHeight - barMargin.top - barMargin.bottom;

const barG = barSvg.append("g")
  .attr("transform", `translate(${barMargin.left}, ${barMargin.top})`);


const COUNTRY_COLOR_PALETTE = [
  "#1f78b4", 
  "#33a02c", 
  "#ff7f00", 
  "#6a3d9a", 
  "#e31a1c", 
  "#b15928", 
  "#a6cee3", 
  "#b2df8a", 
  "#fb9a99", 
  "#cab2d6", 
  "#fdbf6f", 
  "#1b9e77", 
  "#d95f02", 
  "#7570b3", 
  "#e7298a", 
  "#66a61e", 
  "#e6ab02", 
  "#a6761d", 
  "#8c564b", 
  "#17becf"  
];

const countryColorScale = d3.scaleOrdinal(COUNTRY_COLOR_PALETTE);

const OTHERS_COLOR = "#cccccc";

const CHINA_NAMES = new Set([
  "China",
  "China, mainland",
  "China (mainland)"
]);

const USA_NAMES = new Set([
  "United States of America",
  "United States",
  "USA"
]);

function getCountryColor(name) {
  if (!name) return "#dddddd";
  const n = name.trim();

  if (CHINA_NAMES.has(n)) {
    return "#e41a1c";
  }

  if (USA_NAMES.has(n)) {
    return "#08519c";
  }

  return countryColorScale(n);
}


// color for heatmap
const COLOR_SCHEME = d3.interpolateYlOrRd;
const NUM_CLASSES = 7;

const yearSelect   = document.getElementById("yearSelect");
const metricSelect = document.getElementById("metricSelect");

const barYearSlider = document.getElementById("barYearSlider");
const barYearLabel  = document.getElementById("barYearLabel");

let years = [];
let worldFeatures;

let dataBySeries = {};       
let colorScaleBySeries = {}; 

let currentMetric = "total";
let currentYear = null;

let globalMaxTotal = 0;

const SERIES_TOTAL  = "Emissions (thousand metric tons of carbon dioxide)";
const SERIES_PERCAP = "Emissions per capita (Kilograms of carbon dioxide)";

const projection = d3.geoMercator()
  .scale(innerWidth / (2 * Math.PI))
  .translate([innerWidth / 2, innerHeight / 1.6]);

const geoPath = d3.geoPath().projection(projection);

/* ---------- tooltip ---------- */

const tooltip = d3.select("body")
  .append("div")
  .attr("id", "tooltip")
  .style("position", "absolute")
  .style("pointer-events", "none")
  .style("background", "rgba(0,0,0,0.8)")
  .style("color", "#fff")
  .style("padding", "6px 10px")
  .style("border-radius", "4px")
  .style("font-size", "12px")
  .style("line-height", "1.4")
  .style("opacity", 0);


function formatTotal(val) {
  const millions = val / 1e6;
  return millions.toFixed(1) + "M";
}

function formatPerCapita(val) {
  return val.toFixed(1);
}

const formatThousands = d3.format(",.0f");

/* -----------------------data load----------------------- */

Promise.all([
  d3.csv(csvFile),
  d3.json(topoFile)
]).then(([csvData, worldData]) => {
  csvData.forEach(d => {
    d.Year  = +d.Year;
    d.Value = +d.Value;
  });

  years = Array.from(new Set(csvData.map(d => d.Year))).sort((a, b) => a - b);

  function buildSeriesData(seriesName) {
    const sub = csvData.filter(d => d.Series === seriesName);

    const roll = d3.rollup(
      sub,
      v => d3.sum(v, d => d.Value),
      d => d.Region,
      d => d.Year
    );

    const allValues = [];
    for (const [, yearMap] of roll) {
      for (const [, v] of yearMap) {
        allValues.push(v);
      }
    }
    const maxVal = d3.max(allValues);
    const minVal = 0;

    if (seriesName === SERIES_TOTAL) {
      globalMaxTotal = maxVal;   
    }

    const colors = d3.range(NUM_CLASSES).map(i =>
      COLOR_SCHEME(i / (NUM_CLASSES - 1))
    );

    const scale = d3.scaleQuantize()
      .domain([minVal, maxVal])
      .range(colors);

    return { roll, scale };
  }

  const totalData  = buildSeriesData(SERIES_TOTAL);
  const perCapData = buildSeriesData(SERIES_PERCAP);

  dataBySeries = {
    total: totalData.roll,
    perCapita: perCapData.roll
  };

  colorScaleBySeries = {
    total: totalData.scale,
    perCapita: perCapData.scale
  };

  const allCountries = Array.from(totalData.roll.keys());
  countryColorScale.domain(allCountries);

  // TopoJSON
  const objectKey = Object.keys(worldData.objects)[0];
  worldFeatures = topojson.feature(worldData, worldData.objects[objectKey]).features;

  drawBaseMap();

  yearSelect.innerHTML = "";
  years.forEach(y => {
    const opt = document.createElement("option");
    opt.value = y;
    opt.textContent = y;
    yearSelect.appendChild(opt);
  });

  if (!metricSelect.value) {
    metricSelect.value = "total";
  }
  currentMetric = metricSelect.value;

  // default year
  const initialYear = years[0];
  currentYear = initialYear;
  yearSelect.value = initialYear;

  if (barYearSlider && barYearLabel) {
    barYearSlider.min = 0;
    barYearSlider.max = years.length - 1;
    barYearSlider.step = 1;
    barYearSlider.value = 0;
    barYearLabel.textContent = initialYear;

    barYearSlider.addEventListener("input", (e) => {
      const idx = +e.target.value;
      const y = years[idx];
      barYearLabel.textContent = y;
      updatePie(y);
      updateBar(y);   

    });
  }

  updateMap(initialYear);
  updateBar(initialYear);
  if (typeof initLineChart === "function") {
    initLineChart();
  }


  yearSelect.addEventListener("change", (e) => {
    const y = +e.target.value;
    currentYear = y;
    updateMap(y);
    updateBar(y);
    if (barYearSlider && barYearLabel) {
      const idx = years.indexOf(y);
      if (idx >= 0) {
        barYearSlider.value = idx;
        barYearLabel.textContent = y;
      }
    }
  });

  metricSelect.addEventListener("change", (e) => {
    currentMetric = e.target.value;
    updateMap(currentYear);
  });

}).catch(err => {
  console.error("数据加载失败：", err);
});

/* ---------------------- base map---------------------- */

function drawBaseMap() {
  mapG.selectAll("path.country")
    .data(worldFeatures)
    .enter()
    .append("path")
    .attr("class", "country")
    .attr("d", geoPath)
    .attr("stroke", "#999")
    .attr("stroke-width", 0.5)
    .attr("fill", "#eee")
    .style("cursor", "pointer")
    .on("mouseover", handleCountryMouseOver)
    .on("mousemove", handleCountryMouseMove)
    .on("mouseout", handleCountryMouseOut)
    .on("click", handleCountryClickForLineChart); 
}

/* ---------------------- update map ---------------------- */

function updateMap(year) {
  currentYear = year;

  const seriesMap  = dataBySeries[currentMetric];
  const colorScale = colorScaleBySeries[currentMetric];

  if (!seriesMap || !colorScale) return;

  mapG.selectAll("path.country")
    .attr("fill", d => {
      const countryName = (d.properties.name || "").trim();
      const yearMap = seriesMap.get(countryName);
      if (!yearMap) return "#f0f0f0";

      const value = yearMap.get(year);
      if (value == null) return "#f0f0f0";

      return colorScale(value);
    });

  const metricLabel = currentMetric === "total"
    ? "Total emissions"
    : "Per-capita emissions";

  drawLegendVerticalQuantize(colorScale, metricLabel, currentMetric);

  updatePie(year);   
}

/* ---------------------- tooltip  ---------------------- */

function updateTooltipContent(event, d) {
  const countryName = (d.properties.name || "").trim();
  const seriesMap   = dataBySeries[currentMetric];

  let valueText = "No data";
  if (seriesMap && currentYear != null) {
    const yearMap = seriesMap.get(countryName);
    const value = yearMap ? yearMap.get(currentYear) : null;
    if (value != null) {
      if (currentMetric === "total") {
        valueText = formatThousands(value) + " thousand tons CO₂";
      } else {
        valueText = formatPerCapita(value) + " kg CO₂ per person";
      }
    }
  }

  const metricLabel = currentMetric === "total"
    ? "Total emissions"
    : "Per-capita emissions";

  tooltip
    .html(
      `<strong>${countryName}</strong><br/>` +
      `Year: ${currentYear}<br/>` +
      `${metricLabel}: ${valueText}`
    )
    .style("left", (event.pageX + 12) + "px")
    .style("top", (event.pageY + 12) + "px");
}

function handleCountryMouseOver(event, d) {
  const path = d3.select(this);

  const currentFill   = path.attr("fill") || "#f0f0f0";
  const currentStroke = path.attr("stroke") || "#999";

  path.attr("_origFill", currentFill);
  path.attr("_origStroke", currentStroke);

  if (currentFill !== "#f0f0f0" && currentFill !== "#eee") {
    const c = d3.color(currentFill);
    if (c) path.attr("fill", c.darker(0.7));
  }

  path
    .attr("stroke", "#333")
    .attr("stroke-width", 1.5)
    .raise();

  tooltip.style("opacity", 1);
  updateTooltipContent(event, d);
}

function handleCountryMouseMove(event, d) {
  updateTooltipContent(event, d);
}

function handleCountryMouseOut(event, d) {
  const path = d3.select(this);

  const origFill   = path.attr("_origFill")   || "#eee";
  const origStroke = path.attr("_origStroke") || "#999";

  path
    .attr("fill", origFill)
    .attr("stroke", origStroke)
    .attr("stroke-width", 0.5);

  tooltip.style("opacity", 0);
}

/* ----------------------  legend ---------------------- */

function drawLegendVerticalQuantize(colorScale, metricLabel, metricKey) {
  mapSvg.select("#legendGroup").remove();

  const colors     = colorScale.range();
  const thresholds = colorScale.thresholds();
  const n          = colors.length;

  const domain = colorScale.domain();
  const bounds = [domain[0], ...thresholds, domain[1]];

  const legendRectWidth  = 18;
  const legendRectHeight = 180;
  const stepHeight       = legendRectHeight / n;

  const legendX = 30;
  const legendY = mapHeight - legendRectHeight - 60;

  const legendG = mapSvg.append("g")
    .attr("id", "legendGroup")
    .attr("transform", `translate(${legendX}, ${legendY})`);

  legendG.append("rect")
    .attr("x", -10)
    .attr("y", -25)
    .attr("width", 130)
    .attr("height", legendRectHeight + 70)
    .attr("rx", 6)
    .attr("fill", "white")
    .attr("opacity", 0.85);

  const formatter = metricKey === "total" ? formatTotal : formatPerCapita;

  for (let i = 0; i < n; i++) {
    const colorIndex = n - 1 - i;

    legendG.append("rect")
      .attr("x", 0)
      .attr("y", i * stepHeight)
      .attr("width", legendRectWidth)
      .attr("height", stepHeight + 0.5)
      .attr("fill", colors[colorIndex]);

    const upper = bounds[colorIndex + 1];
    const label = formatter(upper);

    legendG.append("text")
      .attr("x", legendRectWidth + 8)
      .attr("y", i * stepHeight + stepHeight / 2 + 3)
      .attr("font-size", "10px")
      .attr("dominant-baseline", "middle")
      .text(label);
  }

  legendG.append("text")
    .attr("x", 0)
    .attr("y", -8)
    .attr("font-size", "12px")
    .attr("font-weight", "bold")
    .text(metricLabel);
}

/* ---------------------- pie chart ---------------------- */

function updatePie(year) {
  const totalSeriesMap = dataBySeries["total"];
  if (!totalSeriesMap) return;

  const entries = [];
  for (const [country, yearMap] of totalSeriesMap.entries()) {
    const v = yearMap.get(year);
    if (v != null && v > 0) entries.push({ country, value: v });
  }

  if (entries.length === 0) {
    pieG.selectAll("*").remove();
    pieSvg.selectAll(".pie-legend-group").remove();
    return;
  }

  entries.sort((a, b) => d3.descending(a.value, b.value));

  const top10   = entries.slice(0, 10);
  const others  = entries.slice(10);
  const othersSum = d3.sum(others, d => d.value);

  let pieData = top10.map(d => ({
    country: d.country,
    value: d.value,
    isOthers: false
  }));

  if (othersSum > 0) {
    pieData.push({
      country: "Others",
      value: othersSum,
      isOthers: true
    });
  }

  const worldTotal = d3.sum(pieData, d => d.value);

  const pie = d3.pie()
    .sort(null)
    .value(d => d.value);

  const arc = d3.arc()
    .innerRadius(0)
    .outerRadius(pieRadius);

  const arcs = pieG.selectAll("path.slice")
    .data(pie(pieData), d => d.data.country);

  arcs.exit().remove();

  arcs.enter()
    .append("path")
    .attr("class", "slice")
    .merge(arcs)
    .attr("d", arc)
    .attr("fill", d => d.data.isOthers ? OTHERS_COLOR : getCountryColor(d.data.country))
    .attr("stroke", "#fff")
    .attr("stroke-width", 1);

  pieG.selectAll("text.pie-label").remove();

  pieSvg.selectAll(".pie-legend-group").remove();

  const legendGroup = pieSvg.append("g")
    .attr("class", "pie-legend-group")
    .attr("transform", `translate(${pieWidth * 0.6}, 70)`);

  const legendItems = legendGroup.selectAll("g.legend-item")
    .data(pieData)
    .enter()
    .append("g")
    .attr("class", "legend-item")
    .attr("transform", (d, i) => `translate(0, ${i * 22})`);

  legendItems.append("rect")
    .attr("x", 0)
    .attr("y", -9)
    .attr("width", 30)
    .attr("height", 14)
    .attr("fill", d => d.isOthers ? OTHERS_COLOR : getCountryColor(d.country))
    .attr("stroke", "#fff")
    .attr("stroke-width", 0.6);

  legendItems.append("text")
    .attr("x", 38)
    .attr("y", 0)
    .attr("dominant-baseline", "middle")
    .attr("font-size", "12px")
    .text(d => {
      const pct = (d.value / worldTotal) * 100;
      return `${d.country}: ${pct.toFixed(1)}%`;
    });

  const titleSel = pieSvg.selectAll("text.pie-title")
    .data([year]);

  titleSel.enter()
    .append("text")
    .attr("class", "pie-title")
    .merge(titleSel)
    .attr("x", pieWidth / 2)
    .attr("y", 26)
    .attr("text-anchor", "middle")
    .attr("font-size", "14px")
    .attr("font-weight", "bold")
    .text(`Share of global total emissions – ${year}`);
}

/* ---------------------- Bar chart ---------------------- */

function updateBar(year) {
  const totalSeriesMap = dataBySeries["total"];
  if (!totalSeriesMap) return;

  const entries = [];
  for (const [country, yearMap] of totalSeriesMap.entries()) {
    const v = yearMap.get(year);
    if (v != null && v > 0) {
      entries.push({ country, value: v });
    }
  }

  if (entries.length === 0) {
    barG.selectAll("*").remove();
    return;
  }

  entries.sort((a, b) => d3.descending(a.value, b.value));
  const top15 = entries.slice(0, 15);

  const x = d3.scaleLinear()
    .domain([0, globalMaxTotal])
    .range([0, barInnerWidth])
    .nice();

  const y = d3.scaleBand()
    .domain(top15.map(d => d.country))
    .range([0, barInnerHeight])
    .padding(0.2);

  barG.selectAll("*").remove();

  const xAxis = d3.axisBottom(x)
    .ticks(5)
    .tickFormat(d => formatThousands(d));

  barG.append("g")
    .attr("transform", `translate(0, ${barInnerHeight})`)
    .call(xAxis)
    .call(g => g.append("text")
      .attr("x", barInnerWidth)
      .attr("y", 32)
      .attr("fill", "#333")
      .attr("text-anchor", "end")
      .attr("font-size", "12px")
      .text("Total emissions (thousand tons of CO₂)"));

  const yAxis = d3.axisLeft(y);
  barG.append("g")
    .call(yAxis)
    .selectAll("text")
    .attr("font-size", "11px");

  barG.selectAll("rect.bar")
    .data(top15, d => d.country)
    .enter()
    .append("rect")
    .attr("class", "bar")
    .attr("y", d => y(d.country))
    .attr("height", y.bandwidth())
    .attr("x", 0)
    .attr("width", d => x(d.value))
    .attr("fill", d => getCountryColor(d.country));

  barG.selectAll("text.bar-label")
    .data(top15, d => d.country)
    .enter()
    .append("text")
    .attr("class", "bar-label")
    .attr("x", d => x(d.value) + 4)
    .attr("y", d => y(d.country) + y.bandwidth() / 2)
    .attr("dominant-baseline", "middle")
    .attr("font-size", "10px")
    .attr("fill", "#333")
    .text(d => formatThousands(d.value));

  barSvg.selectAll("text.bar-title").remove();
  barSvg.append("text")
    .attr("class", "bar-title")
    .attr("x", barWidth / 2)
    .attr("y", 24)
    .attr("text-anchor", "middle")
    .attr("font-size", "14px")
    .attr("font-weight", "bold")
    .text(`Top 15 total emitters – ${year}`);
}
function handleCountryClickForLineChart(event, d) {
  const countryName = (d.properties.name || "").trim();
  if (typeof toggleCountryInLineChart === "function") {
    toggleCountryInLineChart(countryName);
  }
}

