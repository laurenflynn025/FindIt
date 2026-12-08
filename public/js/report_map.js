// Map page: loads open reports as pins from /reports/map/data with AJAX,
// using the filter form. Lost = red, found = green. Clicking a pin opens a
// summary. Clicking the map sets the center point for the distance filter.
(function () {
  'use strict';
  var v = window.FindItValidation;
  var mapEl = document.getElementById('reports-map');
  var form = document.getElementById('map-filters');
  var statusEl = document.getElementById('map-status');
  var errorBox = document.getElementById('map-errors');
  var resultsList = document.getElementById('map-results');
  if (!mapEl || !form || !window.L) {
    if (statusEl) {
      statusEl.textContent = 'The map could not be loaded.';
    }
    return;
  }

  var COLORS = {lost: '#c62828', found: '#2e7d32', center: '#1565c0'};
  // Stevens campus, Hoboken NJ
  var DEFAULT_VIEW = [40.7448, -74.0256];

  var map = L.map(mapEl).setView(DEFAULT_VIEW, 14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  var pinLayer = L.layerGroup().addTo(map);
  var centerMarker = null;
  var radiusCircle = null;
  var firstLoad = true;

  function el(tag, text, className) {
    var node = document.createElement(tag);
    if (text !== undefined && text !== null) {
      node.textContent = text;
    }
    if (className) {
      node.className = className;
    }
    return node;
  }

  // Summary shown when a pin is clicked. Built with textContent so report
  // text can never be read as HTML.
  function popupContent(report) {
    var box = el('div', null, 'map-popup');
    var link = el('a', report.title);
    link.href = '/reports/' + encodeURIComponent(report._id);
    var heading = el('p', null, 'map-popup-title');
    heading.appendChild(link);
    box.appendChild(heading);
    box.appendChild(el('p', (report.type === 'lost' ? 'Lost' : 'Found') + ' - ' + report.status));
    box.appendChild(el('p', report.category + ', ' + report.date));
    if (report.locationDescription) {
      box.appendChild(el('p', report.locationDescription));
    }
    if (report.distanceMiles !== undefined) {
      box.appendChild(el('p', report.distanceMiles + ' miles from the search center'));
    }
    return box;
  }

  function showReports(reports) {
    pinLayer.clearLayers();
    resultsList.textContent = '';
    var bounds = [];
    reports.forEach(function (report) {
      var color = COLORS[report.type] || COLORS.found;
      var marker = L.circleMarker([report.latitude, report.longitude], {
        radius: 9, color: color, fillColor: color, fillOpacity: 0.8, weight: 2
      });
      marker.bindPopup(popupContent(report));
      marker.addTo(pinLayer);
      bounds.push([report.latitude, report.longitude]);

      var item = el('li');
      var link = el('a', report.title);
      link.href = '/reports/' + encodeURIComponent(report._id);
      item.appendChild(link);
      item.appendChild(document.createTextNode(
        ' (' + (report.type === 'lost' ? 'Lost' : 'Found') + ', ' + report.category + ', ' + report.date + ')'
      ));
      resultsList.appendChild(item);
    });
    if (reports.length === 0) {
      resultsList.appendChild(el('li', 'No reports match these filters.'));
    }
    if (firstLoad && bounds.length > 0) {
      map.fitBounds(bounds, {padding: [30, 30], maxZoom: 16});
    }
    firstLoad = false;
  }

  function readForm() {
    return {
      keyword: form.elements.keyword.value,
      category: form.elements.category.value,
      type: form.elements.type.value,
      dateFrom: form.elements.dateFrom.value,
      dateTo: form.elements.dateTo.value,
      distance: form.elements.distance.value,
      latitude: form.elements.latitude.value,
      longitude: form.elements.longitude.value
    };
  }

  function drawRadius(filters) {
    if (radiusCircle) {
      map.removeLayer(radiusCircle);
      radiusCircle = null;
    }
    if (filters.distance !== undefined && centerMarker) {
      radiusCircle = L.circle(centerMarker.getLatLng(), {
        radius: filters.distance * 1609.34,
        color: COLORS.center, fill: false, weight: 1, dashArray: '4 4'
      }).addTo(map);
    }
  }

  function loadReports() {
    var checked = v.filters(readForm());
    if (checked.errors.length > 0) {
      v.showErrors(errorBox, checked.errors);
      return;
    }
    v.showErrors(errorBox, []);
    drawRadius(checked.filters);

    var params = new URLSearchParams();
    Object.keys(checked.filters).forEach(function (key) {
      params.append(key, checked.filters[key]);
    });
    statusEl.textContent = 'Loading reports...';

    fetch('/reports/map/data?' + params.toString(), {headers: {Accept: 'application/json'}})
      .then(function (response) {
        return response.json().then(function (data) {
          return {ok: response.ok, data: data};
        });
      })
      .then(function (result) {
        if (!result.ok) {
          v.showErrors(errorBox, [result.data.error || 'Could not load reports']);
          statusEl.textContent = '';
          return;
        }
        showReports(result.data.reports);
        statusEl.textContent = 'Showing ' + result.data.count + ' report(s).';
      })
      .catch(function () {
        statusEl.textContent = 'Could not reach the server. Please try again.';
      });
  }

  map.on('click', function (event) {
    var lat = Math.round(event.latlng.lat * 1e6) / 1e6;
    var lng = Math.round(event.latlng.lng * 1e6) / 1e6;
    form.elements.latitude.value = lat;
    form.elements.longitude.value = lng;
    if (centerMarker) {
      centerMarker.setLatLng([lat, lng]);
    } else {
      centerMarker = L.circleMarker([lat, lng], {
        radius: 7, color: COLORS.center, fillColor: COLORS.center, fillOpacity: 1
      }).addTo(map).bindTooltip('Search center');
    }
    if (form.elements.distance.value) {
      loadReports();
    }
  });

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    loadReports();
  });

  document.getElementById('clear-filters').addEventListener('click', function () {
    form.reset();
    form.elements.latitude.value = '';
    form.elements.longitude.value = '';
    if (centerMarker) {
      map.removeLayer(centerMarker);
      centerMarker = null;
    }
    loadReports();
  });

  loadReports();
})();
