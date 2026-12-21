// Jellyfish: show the Quick Connect code large.
// Optional. Jellyfin puts "Enter code 123456 to login" in one text node, so CSS cannot style the digits
// alone. This wraps them in <span class="qc-code">; loginpage.css then shows the code big on its own line.
// Without this script the dialog still looks fine (the whole sentence is just enlarged).
(function () {
    'use strict';

    function enhance() {
        const text = document.querySelector('#quickConnectAlert .text');
        if (!text || text.querySelector('.qc-code')) return;
        for (const node of Array.from(text.childNodes)) {
            if (node.nodeType !== Node.TEXT_NODE) continue;
            const m = node.nodeValue.match(/\d{4,}/); // the code, in any language's sentence
            if (!m) continue;
            const after = node.splitText(m.index);
            after.splitText(m[0].length);
            const span = document.createElement('span');
            span.className = 'qc-code';
            span.textContent = m[0];
            after.replaceWith(span);
            return;
        }
    }

    function start() {
        new MutationObserver(enhance).observe(document.body, { childList: true, subtree: true });
        enhance();
    }
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start);
})();
