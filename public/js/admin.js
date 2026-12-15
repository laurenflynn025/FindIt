(function () {
    const forms = document.querySelectorAll('.admin-remove-form');
    for(const form of forms){
        form.addEventListener('submit', (event) => {
            const title = form.dataset.title || 'this report';
            const ok = window.confirm(
                `Remove "${title}"? This also removes its matches and claims and cannot be undone.`    
            );
            if(!ok){
                event.preventDefault();
            }
        });
    }
})();