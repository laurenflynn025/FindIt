// Client-side copies of the report, claim and message checks in helpers.js.
// Each function returns the cleaned value or throws an error message string,
// just like the server versions, so the same messages show on both sides.
(function () {
  'use strict';

  var CATEGORIES = [
    'Electronics', 'Clothing', 'ID Cards', 'Keys', 'Bags', 'Wallets',
    'Jewelry', 'Books', 'Water Bottles', 'Other'
  ];

  function stringCheck(str, fieldName, minLength, maxLength) {
    if (str === null || str === undefined) {
      throw fieldName + ' must be provided';
    }
    if (typeof str !== 'string') {
      throw fieldName + ' must be a string';
    }
    var trimmed = str.trim();
    if (trimmed.length === 0) {
      throw fieldName + ' cannot be empty';
    }
    if (trimmed.length < minLength || trimmed.length > maxLength) {
      throw fieldName + ' must be between ' + minLength + ' and ' + maxLength + ' characters long';
    }
    return trimmed;
  }

  function isGiven(value) {
    return value !== undefined && value !== null && String(value).trim() !== '';
  }

  function title(value) {
    return stringCheck(value, 'Title', 3, 100);
  }

  function description(value) {
    return stringCheck(value, 'Description', 10, 1000);
  }

  function category(value) {
    var trimmed = stringCheck(value, 'Category', 1, 50);
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].toLowerCase() === trimmed.toLowerCase()) {
        return CATEGORIES[i];
      }
    }
    throw 'Category must be one of: ' + CATEGORIES.join(', ');
  }

  function reportType(value) {
    if (!isGiven(value)) {
      throw 'Choose whether you lost or found the item';
    }
    var lower = String(value).trim().toLowerCase();
    if (lower !== 'lost' && lower !== 'found') {
      throw 'Report type must be lost or found';
    }
    return lower;
  }

  function date(value, fieldName) {
    fieldName = fieldName || 'Date';
    var trimmed = stringCheck(value, fieldName, 10, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      throw fieldName + ' must be in YYYY-MM-DD format';
    }
    var parts = trimmed.split('-').map(Number);
    var parsed = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    if (
      parsed.getUTCFullYear() !== parts[0] ||
      parsed.getUTCMonth() !== parts[1] - 1 ||
      parsed.getUTCDate() !== parts[2]
    ) {
      throw fieldName + ' is not a real calendar date';
    }
    if (parts[0] < 2000) {
      throw fieldName + ' cannot be before the year 2000';
    }
    if (parsed.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
      throw fieldName + ' cannot be in the future';
    }
    return trimmed;
  }

  function numberCheck(value, fieldName, min, max) {
    if (!isGiven(value)) {
      throw fieldName + ' must be provided';
    }
    var num = Number(String(value).trim());
    if (!isFinite(num)) {
      throw fieldName + ' must be a number';
    }
    if (num < min || num > max) {
      throw fieldName + ' must be between ' + min + ' and ' + max;
    }
    return num;
  }

  function latitude(value) {
    return numberCheck(value, 'Latitude', -90, 90);
  }

  function longitude(value) {
    return numberCheck(value, 'Longitude', -180, 180);
  }

  function distance(value) {
    return numberCheck(value, 'Distance', 0.1, 100);
  }

  function locationDescription(value) {
    if (!isGiven(value)) {
      return '';
    }
    var trimmed = String(value).trim();
    if (trimmed.length > 100) {
      throw 'Location description cannot be longer than 100 characters';
    }
    return trimmed;
  }

  function verificationQuestion(value) {
    return stringCheck(value, 'Verification question', 5, 200);
  }

  function claimAnswer(value) {
    return stringCheck(value, 'Verification answer', 1, 300);
  }

  function messageText(value) {
    return stringCheck(value, 'Message', 1, 1000);
  }

  function objectId(value, fieldName) {
    var trimmed = stringCheck(value, fieldName, 1, 24);
    if (!/^[0-9a-fA-F]{24}$/.test(trimmed)) {
      throw fieldName + ' is not a valid id';
    }
    return trimmed;
  }

  // Report photos: same limits as MAX_PHOTOS, MAX_PHOTO_BYTES and PHOTO_TYPES in helpers.js.
  // files is a FileList from <input type="file">, keptCount is how many current photos stay.
  var MAX_PHOTOS = 5;
  var MAX_PHOTO_BYTES = 5 * 1024 * 1024;
  var PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

  function photos(files, keptCount) {
    var errors = [];
    var count = files ? files.length : 0;
    if (count + (keptCount || 0) > MAX_PHOTOS) {
      errors.push('A report can have at most ' + MAX_PHOTOS + ' photos');
    }
    for (var i = 0; i < count; i++) {
      if (PHOTO_TYPES.indexOf(files[i].type) === -1) {
        errors.push('Each photo must be a JPG, PNG, WebP or GIF image');
      }
      if (files[i].size > MAX_PHOTO_BYTES) {
        errors.push('Each photo must be ' + MAX_PHOTO_BYTES / (1024 * 1024) + ' MB or smaller');
      }
    }
    return errors.filter(function (message, index) {
      return errors.indexOf(message) === index;
    });
  }

  // Search and map filters. Every filter is optional.
  function filters(raw) {
    var errors = [];
    var result = {};
    function run(field, fn) {
      if (!isGiven(raw[field])) {
        return;
      }
      try {
        result[field] = fn(raw[field]);
      } catch (e) {
        errors.push(e);
      }
    }
    run('keyword', function (v) { return stringCheck(v, 'Keyword', 1, 100); });
    run('category', category);
    run('type', reportType);
    run('dateFrom', function (v) { return date(v, 'Start date'); });
    run('dateTo', function (v) { return date(v, 'End date'); });
    if (result.dateFrom && result.dateTo && result.dateFrom > result.dateTo) {
      errors.push('Start date must be on or before the end date');
    }
    var hasDistance = isGiven(raw.distance);
    var hasPoint = isGiven(raw.latitude) && isGiven(raw.longitude);
    if (hasDistance && !hasPoint) {
      errors.push('To filter by distance, click the map to choose a center point');
    } else if (hasDistance) {
      run('distance', distance);
      run('latitude', latitude);
      run('longitude', longitude);
    }
    return {filters: result, errors: errors};
  }

  // Shows a list of error messages inside a container (or hides it when empty)
  function showErrors(container, errors) {
    container.textContent = '';
    if (!errors || errors.length === 0) {
      container.hidden = true;
      return;
    }
    var intro = document.createElement('p');
    intro.textContent = 'Please fix the following:';
    var list = document.createElement('ul');
    errors.forEach(function (message) {
      var li = document.createElement('li');
      li.textContent = message;
      list.appendChild(li);
    });
    container.appendChild(intro);
    container.appendChild(list);
    container.hidden = false;
  }

  window.FindItValidation = {
    CATEGORIES: CATEGORIES,
    stringCheck: stringCheck,
    title: title,
    description: description,
    category: category,
    reportType: reportType,
    date: date,
    latitude: latitude,
    longitude: longitude,
    distance: distance,
    locationDescription: locationDescription,
    verificationQuestion: verificationQuestion,
    claimAnswer: claimAnswer,
    messageText: messageText,
    objectId: objectId,
    photos: photos,
    filters: filters,
    showErrors: showErrors
  };
})();
