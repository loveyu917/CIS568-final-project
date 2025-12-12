
let lineSvgTotal, lineSvgPerCap;
let gTotal, gPerCap;
let lineInnerWidth, lineInnerHeight;

let selectedCountries = [];
let highlightedCountry = null;

const LINE_PALETTE = [
  "#1f78b4", "#33a02c", "#ff7f00", "#6a3d9a", "#e31a1c",
  "#b15928", "#a6cee3", "#b2df8a", "#fb9a99", "#cab2d6",
  "#fdbf6f", "#1b9e77", "#d95f02", "#7570b3", "#e7298a",
  "#66a61e", "#e6ab02", "#8c564b", "#17becf", "#9467bd"
];
let lineColor = d3.scaleOrdinal(LINE_PALETTE);


function initLineChart() {
  lineSvgTotal = d3.select("#lineChartTotal");
  lineSvgPerCap = d3.select("#lineChartPerCapita");
  if (lineSvgTotal.empty() || lineSvgPerCap.empty()) return;

  const w = +lineSvgTotal.attr("width");
  const h = +lineSvgTotal.attr("height");

  const margin = { top: 40, right: 20, bottom: 40, left: 70 };
  lineInnerWidth = w - margin.left - margin.right;
  lineInnerHeight = h - margin.top - margin.bottom;

  gTotal = lineSvgTotal.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  gPerCap = lineSvgPerCap.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

  lineSvgTotal.append("text")
    .attr("class", "linechart-title-total")
    .attr("x", w / 2)
    .attr("y", 20)                    
    .attr("text-anchor", "middle")
    .attr("font-size", "14px")
    .attr("font-weight", "bold")
    .text("Total CO₂ emissions (thousand tons)");

  lineSvgPerCap.append("text")
    .attr("class", "linechart-title-percap")
    .attr("x", w / 2)
    .attr("y", 20)
    .attr("text-anchor", "middle")
    .attr("font-size", "14px")
    .attr("font-weight", "bold")
    .text("Per-capita CO₂ emissions (kg per person)");

  const totalSeries = dataBySeries["total"];
  const countryList = Array.from(totalSeries.keys()).sort(d3.ascending);
  lineColor.domain(countryList);

  const china = countryList.find(c => c.includes("China"));
  selectedCountries = china ? [china] : [countryList[0]];

  buildCountrySelectorPanel(countryList);

  updateMultiLineCharts();
}


function buildCountrySelectorPanel(countryList) {
  const listDiv = d3.select("#countrySelector");
  const searchInput = d3.select("#countrySearch");

  function renderList(filter = "") {
    listDiv.html("");

    const lower = filter.toLowerCase();

    let filtered = countryList.filter(c => c.toLowerCase().includes(lower));

    const selectedSorted = filtered
      .filter(c => selectedCountries.includes(c))
      .sort(d3.ascending);

    const unselectedSorted = filtered
      .filter(c => !selectedCountries.includes(c))
      .sort(d3.ascending);

    const finalList = [...selectedSorted, ...unselectedSorted];

    finalList.forEach(country => {
      const row = listDiv.append("label")
        .attr("class", "country-item")
        .style("display", "flex")
        .style("align-items", "center")
        .style("gap", "6px")
        .style("margin", "2px 0");

      row.append("input")
        .attr("type", "checkbox")
        .property("checked", selectedCountries.includes(country))
        .on("change", function () {
          if (this.checked) {
            if (!selectedCountries.includes(country))
              selectedCountries.push(country);
          } else {
            selectedCountries = selectedCountries.filter(c => c !== country);
          }
          updateMultiLineCharts();
          renderList(searchInput.node().value);
        });

      row.append("span").text(country);
    });
  }

  renderList();

  if (!searchInput.empty()) {
    searchInput.on("input", function () {
      renderList(this.value);
    });
  }
}

function syncCountryCheckboxes() {
  d3.selectAll("#countrySelector input[type='checkbox']")
    .property("checked", function () {
      return selectedCountries.includes(this.value);
    });
}


function toggleCountryInLineChart(country) {
  country = country.trim();
  const has = selectedCountries.includes(country);

  selectedCountries = has
    ? selectedCountries.filter(c => c !== country)
    : [...selectedCountries, country];

  updateMultiLineCharts();
  syncCountryCheckboxes();
}


function updateMultiLineCharts() {
  const totalSeries = dataBySeries["total"];
  const perSeries = dataBySeries["perCapita"];
  if (!selectedCountries.length) return;

  const totalLines = selectedCountries.map(c => ({
    country: c,
    values: years.map(y => ({ year: y, value: totalSeries.get(c).get(y) || 0 }))
  }));

  const perLines = selectedCountries
    .filter(c => perSeries.has(c))
    .map(c => ({
      country: c,
      values: years.map(y => ({ year: y, value: perSeries.get(c).get(y) || 0 }))
    }));

  const x = d3.scaleLinear()
    .domain(d3.extent(years))
    .range([0, lineInnerWidth]);

  const yTotal = d3.scaleLinear()
    .domain([0, d3.max(totalLines.flatMap(d => d.values.map(v => v.value)))])
    .range([lineInnerHeight, 0])
    .nice();

  const yPer = d3.scaleLinear()
    .domain([0, d3.max(perLines.flatMap(d => d.values.map(v => v.value)))])
    .range([lineInnerHeight, 0])
    .nice();

  gTotal.selectAll("*").remove();
  gPerCap.selectAll("*").remove();

  drawAxes(gTotal, x, yTotal);
  drawAxes(gPerCap, x, yPer);

  drawLineAndScatter(gTotal, totalLines, x, yTotal);
  drawLineAndScatter(gPerCap, perLines, x, yPer);

  drawMiddleLegend();
  applyHighlight();
}


function drawAxes(g, x, y) {
  g.append("g")
    .attr("transform", `translate(0,${lineInnerHeight})`)
    .call(d3.axisBottom(x).tickFormat(d3.format("d")));
  let yFormat;
  const yMax= y.domain()[1];
  if (yMax < 1) {
    yFormat = d3.format(".2f");     
  } else if (yMax < 100) {
    yFormat = d3.format(".1f");      
  } else if (yMax < 10000) {
    yFormat = d3.format(",.0f");    
  } else {
    yFormat = d => formatThousands(d); 
  }

  g.append("g")
    .call(d3.axisLeft(y).tickFormat(yFormat));
  // g.append("g")
  //   .call(d3.axisLeft(y).tickFormat(formatThousands));
}


function drawLineAndScatter(g, dataLines, x, y) {
  const lineGen = d3.line()
    .x(d => x(d.year))
    .y(d => y(d.value));

  g.selectAll(".country-line")
    .data(dataLines)
    .enter()
    .append("path")
    .attr("class", "country-line")
    .attr("fill", "none")
    .attr("stroke-width", 3)
    .attr("stroke", d => lineColor(d.country))
    .attr("d", d => lineGen(d.values));

  // scatter
  g.selectAll(".scatter-group")
    .data(dataLines)
    .enter()
    .append("g")
    .attr("class", "scatter-group")
    .each(function (d) {
      d3.select(this).selectAll("circle")
        .data(d.values)
        .enter()
        .append("circle")
        .attr("cx", v => x(v.year))
        .attr("cy", v => y(v.value))
        .attr("r", 4)
        .attr("fill", lineColor(d.country))
        .attr("class", "scatter-dot")
        .on("mouseover", function (event, v) {
          d3.select(this).transition().attr("r", 7);
          tooltip
            .style("opacity", 1)
            .html(`
              <b>${d.country}</b><br>
              Year: ${v.year}<br>
              Value: ${v.value}
            `)
            .style("left", event.pageX + 15 + "px")
            .style("top", event.pageY - 20 + "px");
        })
        .on("mouseout", function () {
          d3.select(this).transition().attr("r", 4);
          tooltip.style("opacity", 0);
        })
        .on("mousemove", function (event) {
          tooltip
            .style("left", event.pageX + 15 + "px")
            .style("top", event.pageY - 20 + "px");
        });
    });
}

// legend

function drawMiddleLegend() {
  const legendDiv = d3.select("#middle-legend");
  legendDiv.html("");

  selectedCountries.forEach(country => {
    const row = legendDiv.append("div")
      .style("display", "flex")
      .style("align-items", "center")
      .style("cursor", "pointer")
      .style("margin", "4px 0")
      .on("click", () => {
        if (fadedCountries.has(country)) {
          fadedCountries.delete(country);    
        } else {
          fadedCountries.add(country);       
        }
        applyHighlight();
      });

    row.append("div")
      .style("width", "10px")
      .style("height", "10px")
      .style("margin-right", "6px")
      .style("background", lineColor(country))
      .style("border-radius", "2px");

    row.append("span")
      .style("font-size", "12px")
      .style("white-space", "nowrap")
      .text(country);
  });
}



let fadedCountries = new Set();

function applyHighlight() {
  d3.selectAll(".country-line")
    .style("opacity", d => fadedCountries.has(d.country) ? 0.2 : 1);

  d3.selectAll(".scatter-dot")
    .style("opacity", function (_, i, nodes) {
      const country = d3.select(nodes[i].parentNode).datum().country;
      return fadedCountries.has(country) ? 0.2 : 1;
    });

  d3.select("#middle-legend")
  .selectAll("div")
  .style("opacity", function () {

    const span = d3.select(this).select("span");
    if (span.empty()) return 1;   

    const name = span.text();
    return fadedCountries.has(name) ? 0.4 : 1;
  });
}
