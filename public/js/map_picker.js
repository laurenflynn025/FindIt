// Map picker on the create and edit report forms.
// Clicking the map (or dragging the marker) fills the hidden #latitude and
// #longitude inputs that report_form.js and the server check.
(function () {
  'use strict';
  var mapEl = document.getElementById('location-picker');
  var latInput = document.getElementById('latitude');
  var lngInput = document.getElementById('longitude');
  var helpEl = document.getElementById('location-help');
  if (!mapEl || !latInput || !lngInput) {
    return;
  }
  if (!window.L) {
    if (helpEl) {
      helpEl.textContent = 'The map could not be loaded. Please reload the page to choose a location.';
    }
    return;
  }

  // Stevens campus, Hoboken NJ (same default as the search map)
  var DEFAULT_VIEW = [40.7448, -74.0256];

  function readNumber(value) {
    if (value === undefined || value === null || String(value).trim() === '') {
      return null;
    }
    var num = Number(value);
    return isFinite(num) ? num : null;
  }

  // Start from the values already in the form (edit page, or a create form
  // that came back with errors), otherwise from the default view.
  var startLat = readNumber(latInput.value);
  var startLng = readNumber(lngInput.value);
  var hasStart =
    startLat !== null && startLng !== null &&
    startLat >= -90 && startLat <= 90 &&
    startLng >= -180 && startLng <= 180;

  var map = L.map(mapEl).setView(hasStart ? [startLat, startLng] : DEFAULT_VIEW, hasStart ? 16 : 14);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);

  var marker = null;

  function round(num) {
    // 6 decimal places is about 10 cm, plenty for a lost item
    return Math.round(num * 1e6) / 1e6;
  }

  function setLocation(latlng) {
    var wrapped = latlng.wrap();
    var lat = round(wrapped.lat);
    var lng = round(wrapped.lng);
    latInput.value = lat;
    lngInput.value = lng;

    if (!marker) {
      marker = L.marker([lat, lng], {draggable: true, title: 'Item location', keyboard: true}).addTo(map);
      marker.on('dragend', function () {
        setLocation(marker.getLatLng());
      });
    } else {
      marker.setLatLng([lat, lng]);
    }

    if (helpEl) {
      helpEl.textContent =
        'Location set (' + lat.toFixed(5) + ', ' + lng.toFixed(5) + '). ' +
        'Click somewhere else or drag the pin to change it.';
    }
  }

  if (hasStart) {
    setLocation(L.latLng(startLat, startLng));
  }

  map.on('click', function (event) {
    setLocation(event.latlng);
  });

  // Optional: center on the user's current position
  var locateButton = document.getElementById('use-my-location');
  if (locateButton) {
    if (!navigator.geolocation) {
      locateButton.hidden = true;
    } else {
      locateButton.hidden = false;
      locateButton.addEventListener('click', function () {
        locateButton.disabled = true;
        navigator.geolocation.getCurrentPosition(
          function (pos) {
            var here = L.latLng(pos.coords.latitude, pos.coords.longitude);
            map.setView(here, 17);
            setLocation(here);
            locateButton.disabled = false;
          },
          function () {
            if (helpEl) {
              helpEl.textContent = 'Could not get your location. Click the map to mark it instead.';
            }
            locateButton.disabled = false;
          },
          {timeout: 10000}
        );
      });
    }
  }
})();