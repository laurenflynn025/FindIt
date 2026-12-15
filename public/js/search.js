(function () {
    const form = document.getElementById('search-form');
    if(!form){
        return;
    }

    const errorBox = document.getElementById('search-errors');
    const latitude = document.getElementById('search-latitude');
    const longitude = document.getElementById('search-longitude');
    const locationStatus = document.getElementById('location-status');
    const locationButton = document.getElementById('use-location');
    const v = window.FindItValidation;

    function showErrors(errors) {
    errorBox.innerHTML = '';
    const list = document.createElement('ul');
    for (const message of errors) {
      const li = document.createElement('li');
      li.textContent = message;
      list.appendChild(li);
    }
    errorBox.appendChild(list);
    errorBox.hidden = false;
  }

  locationButton.addEventListener('click', () => {
    if (!navigator.geolocation) {
      locationStatus.textContent = 'Your browser cannot share your location.';
      return;
    }
    locationStatus.textContent = 'Finding your location...';
    navigator.geolocation.getCurrentPosition(
      (position) => {
        latitude.value = position.coords.latitude.toFixed(6);
        longitude.value = position.coords.longitude.toFixed(6);
        locationStatus.textContent = 'Location set. Choose a distance and search.';
      },
      () => {
        locationStatus.textContent = 'Could not get your location. Check your browser permissions.';
      }
    );
  });

  form.addEventListener('submit', (event) => {
    const errors = [];
    const keyword = document.getElementById('search-keyword').value.trim();
    const category = document.getElementById('search-category').value;
    const type = document.getElementById('search-type').value;
    const dateFrom = document.getElementById('search-date-from').value;
    const dateTo = document.getElementById('search-date-to').value;
    const distance = document.getElementById('search-distance').value;

    const check = (fn) => {
      try {
        fn();
      } catch (e) {
        errors.push(e);
      }
    };

    if (keyword) {
      check(() => v.stringCheck(keyword, 'Keyword', 1, 100));
    }
    if (category) {
      check(() => v.category(category));
    }
    if (type) {
      check(() => v.reportType(type));
    }
    if (dateFrom) {
      check(() => v.date(dateFrom, 'Start date'));
    }
    if (dateTo) {
      check(() => v.date(dateTo, 'End date'));
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      errors.push('Start date must be on or before the end date');
    }
    if (distance && (!latitude.value || !longitude.value)) {
      errors.push('To filter by distance, click "Use my current location" first');
    } else if (distance) {
      check(() => v.distance(distance));
      check(() => v.latitude(latitude.value));
      check(() => v.longitude(longitude.value));
    }

    // A location with no distance would be rejected by the server, so drop it
    if (!distance) {
      latitude.value = '';
      longitude.value = '';
    }

    if (errors.length > 0) {
      event.preventDefault();
      showErrors(errors);
    }
  });
})();