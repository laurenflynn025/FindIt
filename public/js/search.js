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

    const todayString = () => {
        const d = new Date();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${d.getFullYear()}-${month}-${day}`;
    };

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
    const dateFrom = document.getElementById('search-date-from').value;
    const dateTo = document.getElementById('search-date-to').value;
    const distance = document.getElementById('search-distance').value;
    const today = todayString();

    if (keyword.length > 100) {
      errors.push('Keyword must be 100 characters or fewer');
    }
    if (dateFrom && dateFrom > today) {
      errors.push('Start date cannot be in the future');
    }
    if (dateTo && dateTo > today) {
      errors.push('End date cannot be in the future');
    }
    if (dateFrom && dateTo && dateFrom > dateTo) {
      errors.push('Start date must be on or before the end date');
    }
    if (distance && (!latitude.value || !longitude.value)) {
      errors.push('To filter by distance, click "Use my current location" first');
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