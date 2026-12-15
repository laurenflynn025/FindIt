// Report page: small map of the location, the AJAX claim form, and a
// confirmation prompt on delete/cancel buttons.
(function () {
  'use strict';
  var v = window.FindItValidation;

  // Map with one marker
  var mapEl = document.getElementById('report-location-map');
  if (mapEl && window.L) {
    var lat = Number(mapEl.dataset.latitude);
    var lng = Number(mapEl.dataset.longitude);
    if (isFinite(lat) && isFinite(lng)) {
      var map = L.map(mapEl).setView([lat, lng], 16);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);
      var color = mapEl.dataset.type === 'lost' ? '#c62828' : '#2e7d32';
      L.circleMarker([lat, lng], {
        radius: 10, color: color, fillColor: color, fillOpacity: 0.8
      }).addTo(map);
    }
  }

  // "Are you sure?" on destructive buttons
  var confirmForms = document.querySelectorAll('form.confirm-action');
  for (var i = 0; i < confirmForms.length; i++) {
    confirmForms[i].addEventListener('submit', function (event) {
      if (!window.confirm(this.dataset.confirm || 'Are you sure?')) {
        event.preventDefault();
      }
    });
  }

  // Message and return buttons send report ids in hidden fields
  var startForms = document.querySelectorAll('form.start-conversation, form.return-action');
  for (var j = 0; j < startForms.length; j++) {
    startForms[j].addEventListener('submit', function (event) {
      var problems = [];
      try {
        v.objectId(this.elements.reportId.value, 'Report id');
      } catch (e) {
        problems.push(e);
      }
      var linked = this.elements.myReportId;
      if (linked && linked.value) {
        try {
          v.objectId(linked.value, 'Your report id');
        } catch (e) {
          problems.push(e);
        }
      }
      var box = this.querySelector('.form-errors');
      if (problems.length > 0) {
        event.preventDefault();
        v.showErrors(box, problems);
      } else {
        v.showErrors(box, []);
      }
    });
  }

  // Claim form, sent with fetch so errors show without reloading the page
  var claimForm = document.getElementById('claim-form');
  if (!claimForm) {
    return;
  }
  var errorBox = document.getElementById('claim-errors');
  var success = document.getElementById('claim-success');
  var button = claimForm.querySelector('button[type="submit"]');

  claimForm.addEventListener('submit', function (event) {
    event.preventDefault();
    var errors = [];
    var payload = {};
    try {
      payload.reportId = v.objectId(claimForm.elements.reportId.value, 'Report id');
    } catch (e) {
      errors.push(e);
    }
    try {
      payload.answer = v.claimAnswer(claimForm.elements.answer.value);
    } catch (e) {
      errors.push(e);
    }
    var lostSelect = claimForm.elements.lostReportId;
    if (lostSelect && lostSelect.value) {
      try {
        payload.lostReportId = v.objectId(lostSelect.value, 'Lost report id');
      } catch (e) {
        errors.push(e);
      }
    }
    if (errors.length > 0) {
      v.showErrors(errorBox, errors);
      return;
    }
    v.showErrors(errorBox, []);
    button.disabled = true;

    fetch('/claims', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify(payload)
    })
      .then(function (response) {
        return response.json().then(function (data) {
          return {ok: response.ok, data: data};
        });
      })
      .then(function (result) {
        if (!result.ok) {
          v.showErrors(errorBox, [result.data.error || 'Could not send your claim']);
          button.disabled = false;
          return;
        }
        claimForm.hidden = true;
        success.textContent = result.data.message;
        success.hidden = false;
      })
      .catch(function () {
        v.showErrors(errorBox, ['Could not reach the server. Please try again.']);
        button.disabled = false;
      });
  });
})();
