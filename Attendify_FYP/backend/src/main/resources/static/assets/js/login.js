/* ============================================================
   Sign-in and sign-up page.

   Sign in  → POST /api/auth/login
   Sign up  → POST /api/auth/signup  (saved as PENDING; an
              administrator approves it before the first sign-in,
              so a stranger cannot register as teaching staff)

   There is deliberately no "register as administrator" option and
   no role field trusted by the client: the backend only accepts
   STUDENT or LECTURER here.
   ============================================================ */
(function () {
  'use strict';

  var ID_RE = /^[A-Za-z0-9-]{3,20}$/;
  var EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  /* ---------- tabs ---------- */
  var tabSignin = document.getElementById('tab-signin');
  var tabSignup = document.getElementById('tab-signup');
  var panelSignin = document.getElementById('panel-signin');
  var panelSignup = document.getElementById('panel-signup');

  function showTab(name) {
    var signin = name === 'signin';
    if (!tabSignin || !tabSignup) return;

    tabSignin.setAttribute('aria-selected', signin ? 'true' : 'false');
    tabSignup.setAttribute('aria-selected', signin ? 'false' : 'true');
    panelSignin.hidden = !signin;
    panelSignup.hidden = signin;

    var focus = signin ? document.getElementById('login-id') : document.getElementById('su-name');
    if (focus) focus.focus();
  }

  if (tabSignin) tabSignin.addEventListener('click', function () { showTab('signin'); });
  if (tabSignup) tabSignup.addEventListener('click', function () { showTab('signup'); });

  /* ---------- shared helpers ---------- */
  function setError(id, message) {
    var el = document.getElementById(id);
    if (el) el.textContent = message || '';
  }

  function showAlert(id, message) {
    var el = document.getElementById(id);
    if (!el) return;
    el.hidden = !message;
    el.textContent = message || '';
  }

  function mark(el, bad) {
    if (!el) return;
    if (bad) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
  }

  function clearSignupErrors() {
    showAlert('signup-error', '');
    ['name', 'email', 'id', 'password', 'confirm'].forEach(function (key) {
      setError('err-su-' + key, '');
      mark(document.getElementById(key === 'id' ? 'su-id' : 'su-' + key), false);
    });
  }

  /* ============================================================
     SIGN IN
     ============================================================ */
  var signinForm = document.getElementById('login-form');
  var idInput = document.getElementById('login-id');
  var pwInput = document.getElementById('login-password');
  var signinSubmit = document.getElementById('login-submit');

  /* Already signed in? Go straight to the right dashboard. */
  var existing = Auth.read();
  if (existing) {
    location.replace(Auth.homeFor(existing.role));
    return;
  }

  function showSigninError(message) {
    var el = document.getElementById('login-error');
    if (!el) return;
    el.hidden = !message;
    el.innerHTML = message
      ? '<strong>Could not sign in</strong>' + UI.esc(message)
      : '';
  }

  function clearSigninErrors() {
    showSigninError('');
    setError('login-id-error', '');
    setError('login-password-error', '');
    mark(idInput, false);
    mark(pwInput, false);
  }

  if (signinForm) {
    signinForm.addEventListener('submit', function (event) {
      event.preventDefault();
      clearSigninErrors();

      var ok = true;
      if (!idInput.value.trim()) {
        setError('login-id-error', 'Enter your account ID.');
        mark(idInput, true);
        ok = false;
      }
      if (!pwInput.value) {
        setError('login-password-error', 'Enter your password.');
        mark(pwInput, true);
        ok = false;
      }
      if (!ok) return;

      UI.setBusy(signinSubmit, true, 'Signing in…');

      UI.api('POST', '/api/auth/login', {
        studentId: idInput.value.trim(),
        password: pwInput.value
      })
        .then(function (res) {
          if (!res || res.success === false) {
            throw new Error((res && res.message) || 'Invalid ID or password.');
          }
          Auth.save({
            studentId: res.studentId,
            name: res.name,
            role: res.role,
            email: res.email || null,
            fingerprintId: res.fingerprintId || null,
            fingerprintRegistered: !!res.fingerprintRegistered
          });
          location.replace(Auth.homeFor(res.role));
        })
        .catch(function (err) {
          if (err.status === 403) {
            showSigninError('Your account is awaiting administrator approval. Ask an administrator to approve it.');
          } else if (err.status === 401) {
            showSigninError('Invalid ID or password.');
            setError('login-password-error', 'Check your password and try again.');
            mark(pwInput, true);
            pwInput.value = '';
          } else {
            showSigninError(err.message || 'Sign-in failed. Is the backend running?');
          }
        })
        .finally(function () {
          UI.setBusy(signinSubmit, false);
        });
    });
  }

  /* Demo chips fill the form so the viva demo needs no typing. */
  UI.$$('[data-fill]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      clearSigninErrors();
      idInput.value = chip.dataset.fill;
      pwInput.value = '1234';
      pwInput.focus();
    });
  });

  /* ============================================================
     SIGN UP
     ============================================================ */
  var signupForm = document.getElementById('signup-form');
  var signupSuccess = document.getElementById('signup-success');
  var signupSubmit = document.getElementById('signup-submit');
  var role = 'STUDENT';

  var suName = document.getElementById('su-name');
  var suEmail = document.getElementById('su-email');
  var suId = document.getElementById('su-id');
  var suIdLabel = document.getElementById('su-id-label');
  var suProgramme = document.getElementById('su-programme');
  var suYear = document.getElementById('su-year');
  var suIntake = document.getElementById('su-intake');
  var suDepartment = document.getElementById('su-department');
  var suOffice = document.getElementById('su-office');
  var suPhone = document.getElementById('su-phone');
  var suPassword = document.getElementById('su-password');
  var suConfirm = document.getElementById('su-confirm');

  function setRole(next) {
    role = next;
    UI.$$('[data-role-btn]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', String(btn.dataset.roleBtn === next));
    });
    document.getElementById('fields-student').hidden = next !== 'STUDENT';
    document.getElementById('fields-lecturer').hidden = next !== 'LECTURER';
    if (suIdLabel) suIdLabel.textContent = next === 'STUDENT' ? 'Student ID' : 'Lecturer ID';
    if (suId) suId.placeholder = next === 'STUDENT' ? 'S20230145' : 'LEC002';
  }

  UI.$$('[data-role-btn]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setRole(btn.dataset.roleBtn);
      clearSignupErrors();
    });
  });

  if (suPassword) {
    suPassword.addEventListener('input', function () {
      var value = suPassword.value;
      var hint = document.getElementById('pw-strength');
      if (!hint) return;
      if (!value) {
        hint.textContent = 'At least 8 characters, with a letter and a number.';
        hint.className = 'hint';
      } else if (value.length < 8 || !/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
        hint.textContent = 'Too weak — use 8+ characters with a letter and a number.';
        hint.className = 'hint is-bad';
      } else {
        hint.textContent = 'Password looks good.';
        hint.className = 'hint is-ok';
      }
    });
  }

  function validateSignup() {
    var ok = true;
    clearSignupErrors();

    if (suName.value.trim().length < 2) {
      setError('err-su-name', 'Enter your full name.');
      mark(suName, true);
      ok = false;
    }
    if (!EMAIL_RE.test(suEmail.value.trim())) {
      setError('err-su-email', 'Enter a valid email address.');
      mark(suEmail, true);
      ok = false;
    }
    if (!ID_RE.test(suId.value.trim())) {
      setError('err-su-id', 'Use 3-20 letters, digits or dashes.');
      mark(suId, true);
      ok = false;
    }
    if (suPassword.value.length < 8
        || !/[A-Za-z]/.test(suPassword.value)
        || !/[0-9]/.test(suPassword.value)) {
      setError('err-su-password', 'Use at least 8 characters, with a letter and a number.');
      mark(suPassword, true);
      ok = false;
    }
    if (suConfirm.value !== suPassword.value) {
      setError('err-su-confirm', 'The two passwords do not match.');
      mark(suConfirm, true);
      ok = false;
    }
    return ok;
  }

  function summaryRow(term, value) {
    return '<div><dt>' + UI.esc(term) + '</dt><dd>' + UI.esc(value) + '</dd></div>';
  }

  if (signupForm) {
    signupForm.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!validateSignup()) return;

      var payload = {
        role: role,
        name: suName.value.trim(),
        email: suEmail.value.trim(),
        studentId: suId.value.trim(),
        phone: suPhone.value.trim(),
        password: suPassword.value
      };

      if (role === 'STUDENT') {
        payload.programme = suProgramme.value;
        payload.yearOfStudy = suYear.value;
        payload.intake = suIntake.value.trim();
      } else {
        payload.department = suDepartment.value.trim();
        payload.office = suOffice.value.trim();
      }

      UI.setBusy(signupSubmit, true, 'Creating account…');

      UI.api('POST', '/api/auth/signup', payload)
        .then(function (res) {
          var rows = summaryRow('Account ID', res.studentId || payload.studentId) +
            summaryRow('Name', payload.name) +
            summaryRow('Email', payload.email) +
            summaryRow('Role', role === 'STUDENT' ? 'Student' : 'Lecturer');
          if (role === 'STUDENT' && payload.programme) {
            rows += summaryRow('Programme', payload.programme);
          }
          if (role === 'STUDENT' && payload.yearOfStudy) {
            rows += summaryRow('Year', payload.yearOfStudy);
          }
          if (role === 'LECTURER' && payload.department) {
            rows += summaryRow('Department', payload.department);
          }
          rows += summaryRow('Status', 'Pending approval');

          document.getElementById('success-summary').innerHTML = rows;
          signupForm.hidden = true;
          signupSuccess.hidden = false;
        })
        .catch(function (err) {
          var field = err.data && err.data.field;
          if (field === 'studentId') {
            setError('err-su-id', err.message);
            mark(suId, true);
          } else if (field === 'email') {
            setError('err-su-email', err.message);
            mark(suEmail, true);
          } else if (field === 'password') {
            setError('err-su-password', err.message);
            mark(suPassword, true);
          } else {
            showAlert('signup-error', err.message || 'Could not create the account.');
          }
        })
        .finally(function () {
          UI.setBusy(signupSubmit, false);
        });
    });
  }

  var successBack = document.getElementById('success-back');
  if (successBack) {
    successBack.addEventListener('click', function () {
      signupForm.hidden = false;
      signupSuccess.hidden = true;
      signupForm.reset();
      setRole('STUDENT');
      showTab('signin');
      if (idInput) idInput.value = suId.value.trim();
    });
  }

  /* ?tab=signup opens the form directly (useful for the demo). */
  if (/[?&]tab=signup/.test(location.search)) showTab('signup');
  else if (idInput) idInput.focus();
})();
