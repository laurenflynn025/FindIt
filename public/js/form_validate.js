(function () {
  const US_STATES = [
    'AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA',
    'KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM',
    'NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA',
    'WV','WI','WY'
  ];

  function nameCheck(name, fieldName) {
    const trimmed = name.trim();
    if (trimmed.length === 0) throw `${fieldName} cannot be empty`;
    if (!/^[A-Za-z'-]+$/.test(trimmed)) throw `${fieldName} can only contain letters, apostrophes and hyphens`;
    if (trimmed.length < 2 || trimmed.length > 25) throw `${fieldName} must be between 2 and 25 characters long`;
  }

  function usernameCheck(username) {
    const trimmed = username.trim();
    if (trimmed.length === 0) throw `username cannot be empty`;
    if (!/^[A-Za-z0-9]+$/.test(trimmed)) throw `username can only contain letters and digits`;
    if (trimmed.length < 5 || trimmed.length > 15) throw `username must be between 5 and 15 characters long`;
  }

  function emailCheck(email) {
    const trimmed = email.trim().toLowerCase();
    if (trimmed.length === 0) throw `email cannot be empty`;
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(trimmed)) throw `email must be a valid email address`;
  }

  function passwordCheck(password) {
    if (password.length === 0) throw `password cannot be empty`;
    if (/\s/.test(password)) throw `password cannot contain spaces`;
    if (password.length < 8) throw `password must be at least 8 characters long`;
    if (!/[A-Z]/.test(password)) throw `password must contain at least one uppercase letter`;
    if (!/[a-z]/.test(password)) throw `password must contain at least one lowercase letter`;
    if (!/[0-9]/.test(password)) throw `password must contain at least one digit`;
    if (!/[^A-Za-z0-9]/.test(password)) throw `password must contain at least one special character`;
  }

  function cityCheck(city) {
    const trimmed = city.trim();
    if (trimmed.length === 0) throw `city cannot be empty`;
    if (!/^[A-Za-z .'-]+$/.test(trimmed)) throw `city can only contain letters, spaces, periods, apostrophes and hyphens`;
    if (trimmed.length < 2 || trimmed.length > 50) throw `city must be between 2 and 50 characters long`;
  }

  function stateCheck(state) {
    if (!US_STATES.includes(state.trim().toUpperCase())) throw `state must be a valid two-letter US state code`;
  }

  const errorList = document.getElementById('error-list');

  function showErrors(errors) {
    errorList.innerHTML = '';
    for (const message of errors) {
      const li = document.createElement('li');
      li.textContent = message;
      errorList.appendChild(li);
    }
    errorList.hidden = false;
  }

  function run(check, errors) {
    try {
      check();
    } catch (e) {
      errors.push(e);
    }
  }

  const value = (id) => document.getElementById(id).value;

  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    registerForm.addEventListener('submit', (event) => {
      const errors = [];
      run(() => nameCheck(value('firstName'), 'first name'), errors);
      run(() => nameCheck(value('lastName'), 'last name'), errors);
      run(() => usernameCheck(value('username')), errors);
      run(() => emailCheck(value('email')), errors);
      run(() => passwordCheck(value('password')), errors);
      if (value('password') !== value('confirmPassword')) {
        errors.push('password and confirm password must match');
      }
      run(() => cityCheck(value('city')), errors);
      run(() => stateCheck(value('state')), errors);

      if (errors.length > 0) {
        event.preventDefault();
        showErrors(errors);
      }
    });
  }

  const signinForm = document.getElementById('signin-form');
  if (signinForm) {
    signinForm.addEventListener('submit', (event) => {
      const errors = [];
      run(() => emailCheck(value('email')), errors);
      if (value('password').length === 0) {
        errors.push('password cannot be empty');
      }

      if (errors.length > 0) {
        event.preventDefault();
        showErrors(errors);
      }
    });
  }

  const profileForm = document.getElementById('profile-form');
  if (profileForm) {
    profileForm.addEventListener('submit', (event) => {
      const errors = [];
      run(() => nameCheck(value('firstName'), 'first name'), errors);
      run(() => nameCheck(value('lastName'), 'last name'), errors);
      run(() => usernameCheck(value('username')), errors);
      run(() => emailCheck(value('email')), errors);
      run(() => cityCheck(value('city')), errors);
      run(() => stateCheck(value('state')), errors);

      if (errors.length > 0) {
        event.preventDefault();
        showErrors(errors);
      }
    });
  }

})();