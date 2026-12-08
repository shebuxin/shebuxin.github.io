const WORLD_MAP_URL = "https://esm.sh/@d3-maps/atlas@1.0.0/world/countries/countries-110m";
const TOPOJSON_URL = "https://esm.sh/topojson-client@3.1.0";
const D3_GEO_URL = "https://esm.sh/d3-geo@3.1.1";
const SVG_NS = "http://www.w3.org/2000/svg";

function svgElement(name, attributes) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  return element;
}

async function renderCollaboratorMap(root) {
  const isChinese = root.dataset.mapLang === "zh";
  const data = root.querySelector("[data-collaborator-data]");
  const stage = root.querySelector("[data-map-stage]");
  const mapLayer = root.querySelector("[data-map-layer]");
  const markerLayer = root.querySelector("[data-marker-layer]");
  const status = root.querySelector("[data-map-status]");
  const controls = root.querySelector("[data-map-controls]");
  const select = root.querySelector("[data-location-select]");
  const fallback = root.querySelector("[data-map-fallback]");

  try {
    const regions = JSON.parse(data.textContent);
    const [{ default: world }, { feature }, { geoEqualEarth, geoPath }] = await Promise.all([
      import(WORLD_MAP_URL),
      import(TOPOJSON_URL),
      import(D3_GEO_URL)
    ]);

    const countries = feature(world, world.objects.features);
    const projection = geoEqualEarth().fitExtent([[8, 8], [952, 492]], countries);
    const path = geoPath(projection);

    mapLayer.appendChild(svgElement("path", {
      class: "collaborator-map__sphere",
      d: path({ type: "Sphere" })
    }));
    for (const country of countries.features) {
      mapLayer.appendChild(svgElement("path", {
        class: "collaborator-map__country",
        d: path(country)
      }));
    }

    const markers = new Map();
    for (const region of regions) {
      const [x, y] = projection([region.longitude, region.latitude]);
      const marker = svgElement("g", {
        class: "collaborator-map__marker",
        "data-region-id": region.id,
        transform: `translate(${x},${y})`
      });
      const title = document.createElementNS(SVG_NS, "title");
      const count = region.collaborator_count;
      const countLabel = isChinese ? `${count} 位合作者` : `${count} ${count === 1 ? "collaborator" : "collaborators"}`;
      title.textContent = `${region.label}: ${countLabel}`;
      marker.append(
        title,
        svgElement("circle", { class: "collaborator-map__selection-ring", r: 15 }),
        svgElement("circle", { class: "collaborator-map__marker-halo", r: 9 }),
        svgElement("circle", { class: "collaborator-map__marker-dot", r: 3.75 })
      );
      markerLayer.appendChild(marker);
      markers.set(region.id, marker);
    }

    function highlightSelectedRegion() {
      for (const [id, marker] of markers) {
        marker.classList.toggle("is-selected", id === select.value);
      }
    }

    select.addEventListener("change", highlightSelectedRegion);
    highlightSelectedRegion();
    stage.hidden = false;
    controls.hidden = false;
    fallback.hidden = true;
    status.hidden = true;
  } catch (error) {
    status.textContent = isChinese ? "地图暂时无法加载。" : "The map is temporarily unavailable.";
    console.error("Unable to load the collaboration map.", error);
  }
}

document.querySelectorAll("[data-collaborator-map]").forEach(renderCollaboratorMap);
