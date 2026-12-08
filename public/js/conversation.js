// Conversation page: sends messages with fetch (no page reload) and checks for
// new messages every 10 seconds.
(function () {
  'use strict';
  var v = window.FindItValidation;
  var list = document.getElementById('message-list');
  var form = document.getElementById('message-form');
  if (!list || !form) {
    return;
  }
  var errorBox = document.getElementById('message-errors');
  var textarea = document.getElementById('message-text');
  var button = form.querySelector('button[type="submit"]');
  var conversationId = list.dataset.conversationId;
  var lastSentAt = list.dataset.lastSentAt || '';
  var shown = {};
  var items = list.querySelectorAll('li[data-message-id]');
  for (var i = 0; i < items.length; i++) {
    shown[items[i].dataset.messageId] = true;
  }

  function addMessage(message) {
    if (shown[message._id]) {
      return;
    }
    shown[message._id] = true;
    var empty = document.getElementById('no-messages');
    if (empty) {
      empty.remove();
    }
    var li = document.createElement('li');
    li.className = 'message' + (message.isMine ? ' mine' : '');
    li.dataset.messageId = message._id;
    var meta = document.createElement('p');
    meta.className = 'message-meta';
    var who = document.createElement('strong');
    who.textContent = message.isMine ? 'You' : message.senderUsername;
    var time = document.createElement('time');
    time.setAttribute('datetime', message.sentAt);
    time.textContent = message.sentAtText;
    meta.appendChild(who);
    meta.appendChild(document.createTextNode(' '));
    meta.appendChild(time);
    var text = document.createElement('p');
    text.className = 'message-text';
    text.textContent = message.text;
    li.appendChild(meta);
    li.appendChild(text);
    list.appendChild(li);
    if (!lastSentAt || message.sentAt > lastSentAt) {
      lastSentAt = message.sentAt;
    }
    li.scrollIntoView({block: 'nearest'});
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var text;
    try {
      text = v.messageText(textarea.value);
    } catch (e) {
      v.showErrors(errorBox, [e]);
      return;
    }
    v.showErrors(errorBox, []);
    button.disabled = true;

    fetch('/conversations/' + encodeURIComponent(conversationId) + '/messages', {
      method: 'POST',
      headers: {'Content-Type': 'application/json', Accept: 'application/json'},
      body: JSON.stringify({text: text})
    })
      .then(function (response) {
        return response.json().then(function (data) {
          return {ok: response.ok, data: data};
        });
      })
      .then(function (result) {
        button.disabled = false;
        if (!result.ok) {
          v.showErrors(errorBox, [result.data.error || 'Could not send your message']);
          return;
        }
        addMessage(result.data.message);
        textarea.value = '';
        textarea.focus();
      })
      .catch(function () {
        button.disabled = false;
        v.showErrors(errorBox, ['Could not reach the server. Please try again.']);
      });
  });

  function checkForNew() {
    var url = '/conversations/' + encodeURIComponent(conversationId) + '/messages';
    if (lastSentAt) {
      url += '?after=' + encodeURIComponent(lastSentAt);
    }
    fetch(url, {headers: {Accept: 'application/json'}})
      .then(function (response) {
        return response.ok ? response.json() : null;
      })
      .then(function (data) {
        if (data && data.messages) {
          data.messages.forEach(addMessage);
        }
      })
      .catch(function () {
        // try again on the next tick
      });
  }
  setInterval(checkForNew, 10000);
})();
