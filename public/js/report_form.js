// Create and edit report form: shows the verification question only for found
// items and checks every field before the form is sent.
// The map picker (Neil) fills the hidden #latitude and #longitude inputs.
(function () {
  'use strict';
  var form = document.getElementById('report-form');
  if (!form) {
    return;
  }
  var v = window.FindItValidation;
  var errorBox = document.getElementById('form-errors');
  var verificationGroup = document.getElementById('verification-group');
  var typeRadios = form.querySelectorAll('input[name="type"][type="radio"]');
  var fixedType = document.getElementById('report-type-fixed');

  function currentType() {
    if (fixedType) {
      return fixedType.value;
    }
    for (var i = 0; i < typeRadios.length; i++) {
      if (typeRadios[i].checked) {
        return typeRadios[i].value;
      }
    }
    return '';
  }

  function updateVerificationField() {
    if (verificationGroup) {
      verificationGroup.hidden = currentType() !== 'found';
    }
  }
  for (var i = 0; i < typeRadios.length; i++) {
    typeRadios[i].addEventListener('change', updateVerificationField);
  }
  updateVerificationField();

  form.addEventListener('submit', function (event) {
    var errors = [];
    function run(fn, value) {
      try {
        fn(value);
      } catch (e) {
        errors.push(e);
      }
    }

    var type = currentType();
    run(v.reportType, type);
    run(v.title, form.elements.title.value);
    run(v.description, form.elements.description.value);
    run(v.category, form.elements.category.value);
    run(v.date, form.elements.date.value);
    try {
      v.latitude(form.elements.latitude.value);
      v.longitude(form.elements.longitude.value);
    } catch (e) {
      errors.push('Choose the location on the map');
    }
    run(v.locationDescription, form.elements.locationDescription.value);
    if (type === 'found' && form.elements.verificationQuestion) {
      run(v.verificationQuestion, form.elements.verificationQuestion.value);
    }
    if (form.elements.photos) {
      var current = form.querySelectorAll('input[name="removePhotos"]').length;
      var removing = form.querySelectorAll('input[name="removePhotos"]:checked').length;
      errors = errors.concat(v.photos(form.elements.photos.files, current - removing));
    }

    if (errors.length > 0) {
      event.preventDefault();
      v.showErrors(errorBox, errors);
      errorBox.scrollIntoView({behavior: 'smooth', block: 'start'});
    } else {
      v.showErrors(errorBox, []);
    }
  });
})();
