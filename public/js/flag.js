
(function () {
    const REASONS = ['Spam', 'Inappropriate', 'Suspected false claim', 'Duplicate', 'Other'];

    function showMessage(element, text, isError){
        element.textContent = text;
        element.className = 'flag-message ' + (isError ? 'errors' : 'success');
        element.hidden = false;
    }

    const forms = document.querySelectorAll('.flag-form');
    for(const form of forms){
        form.addEventListener('submit', async (event) => {
            event.preventDefault();

            const message = form.querySelector('.flag-message');
            const button = form.querySelector('button[type="submit"]');
            const reason = form.elements.reason.value;
            const details = form.elements.details.value.trim();

            const errors = [];
            if(!REASONS.includes(reason)){
                errors.push('Choose a reason for the flag');
            }
            if(details.length > 500){
                errors.push('Details must be 500 characters or fewer');
            }
            if(errors.length > 0){
                showMessage(message, errors.join('. '), true);
                return;
            }

            button.disabled = true;
            try {
                const response = await fetch('/flags', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json', Accept: 'application/json'},
                    body: JSON.stringify({
                        targetType: form.elements.targetType.value,
                        targetId: form.elements.targetId.value,
                        reason: reason,
                        details: details
                    })
                });
                const data = await response.json();

                if(!response.ok){
                    showMessage(message, data.error || 'Could not send the flag', true);
                    button.disabled = false;
                    return;
                }

                showMessage(message, data.message, false);
                form.elements.reason.disabled = true;
                form.elements.details.disabled = true;
            } catch (e) {
                showMessage(message, 'Could not reach the server. Try again.', true);
                button.disabled = false;
            }
        });
    }
})();